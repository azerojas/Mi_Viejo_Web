import { HttpStatus, Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { and, asc, desc, eq, inArray, lt, ne, sql } from 'drizzle-orm';
import { randomInt } from 'node:crypto';
import { ApiError, Conflict, NotFound } from '../../common/errors';
import { ENV, Env } from '../../config/env';
import { InjectDb, pgCode, type Db, type Tx } from '../../db/database';
import { products, productVariants, storeOrderItems, storeOrders, users } from '../../db/schema';
import { CacheService } from '../../infra/cache';
import { JobQueue } from '../../infra/queue';
import { AuditService } from '../audit/audit.service';
import { PAYMENT_PROVIDER, type PaymentAction, type PaymentProvider } from '../shop/payments';
import { money } from '../shop/shop.service';
import { DELIVERY_CITIES, PICKUP, STORE_HOLD_MINUTES } from './store.constants';
import type { CreateStoreOrderDto } from './store.schemas';

const CACHE_SPACE = 'store';
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
/** Código de pedido de la tienda: «TD-» para no confundirlo con una compra de entradas («MV-»). */
const orderCode = () => `TD-${Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')}`;

type ProductRow = typeof products.$inferSelect;
type VariantRow = typeof productVariants.$inferSelect;
type OrderRow = typeof storeOrders.$inferSelect;

const productView = (p: ProductRow, variants: VariantRow[]) => ({
  slug: p.slug, name: p.name, description: p.description, category: p.category, priceCents: p.priceCents, currency: 'BOB', image: p.image,
  available: variants.reduce((sum, v) => sum + v.stock, 0),
  variants: variants.map((v) => ({ id: v.id, size: v.size, color: v.color, available: v.stock })),
});

@Injectable()
export class StoreService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Store');
  private timer?: NodeJS.Timeout;

  constructor(
    @InjectDb() private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    @Inject(PAYMENT_PROVIDER) private readonly payments: PaymentProvider,
    private readonly cache: CacheService,
    private readonly queue: JobQueue,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    if (this.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => this.expireStale().catch((err) => this.log.error({ err }, 'No se pudieron vencer los pedidos')), 60_000);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  // ---- Catálogo (público) ----

  /** Todos los productos publicados con sus variantes y stock. Caché corta: el stock real se valida al reservar. */
  async catalog() {
    return this.cache.wrap(CACHE_SPACE, 'all', 5, async () => {
      const rows = await this.db.select().from(products).where(eq(products.published, true)).orderBy(asc(products.sortOrder), asc(products.name));
      const variants = rows.length
        ? await this.db.select().from(productVariants).where(inArray(productVariants.productId, rows.map((p) => p.id))).orderBy(asc(productVariants.sortOrder))
        : [];
      return { products: rows.map((p) => productView(p, variants.filter((v) => v.productId === p.id))) };
    });
  }

  async product(slug: string) {
    const found = (await this.catalog()).products.find((p) => p.slug === slug);
    if (!found) throw NotFound('Producto');
    return found;
  }

  /** Opciones de entrega para el checkout. */
  delivery() {
    return { pickup: PICKUP, cities: DELIVERY_CITIES, holdMinutes: STORE_HOLD_MINUTES };
  }

  // ---- Pedidos ----

  /**
   * Reserva el pedido, con las mismas garantías que las entradas:
   * idempotencia, un pedido abierto por persona (el anterior sin pagar se cancela y devuelve su stock),
   * stock retenido con UPDATE condicionado (sin sobreventa) y precios y envío calculados en el servidor.
   */
  async createOrder(userId: string, dto: CreateStoreOrderDto, key?: string) {
    try {
      const id = await this.db.transaction(async (tx) => {
        if (key) {
          const [prev] = await tx.select({ id: storeOrders.id }).from(storeOrders).where(and(eq(storeOrders.userId, userId), eq(storeOrders.idempotencyKey, key)));
          if (prev) return prev.id;
        }
        await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');

        const stale = await tx.update(storeOrders).set({ status: 'cancelled' }).where(and(eq(storeOrders.userId, userId), eq(storeOrders.status, 'pending'))).returning({ id: storeOrders.id });
        for (const o of stale) await this.release(tx, o.id);

        const rows = await tx
          .select({ variant: productVariants, product: products })
          .from(productVariants)
          .innerJoin(products, eq(productVariants.productId, products.id))
          .where(inArray(productVariants.id, dto.items.map((i) => i.variantId)));
        const byId = new Map(rows.map((r) => [r.variant.id, r]));

        let subtotal = 0;
        for (const item of dto.items) {
          const row = byId.get(item.variantId);
          if (!row || !row.product.published) throw Conflict('product_unavailable', 'Uno de los productos ya no está a la venta. Revisa tu bolsa.');
          const [held] = await tx
            .update(productVariants)
            .set({ stock: sql`${productVariants.stock} - ${item.quantity}` })
            .where(and(eq(productVariants.id, item.variantId), sql`${productVariants.stock} >= ${item.quantity}`))
            .returning({ id: productVariants.id });
          if (!held) throw Conflict('out_of_stock', `No hay stock suficiente de «${label(row.product.name, row.variant)}».`);
          subtotal += row.product.priceCents * item.quantity;
        }

        const delivery = dto.fulfillment === 'delivery';
        const shipping = delivery ? DELIVERY_CITIES.find((c) => c.name === dto.city)!.cents : 0;
        const [order] = await tx
          .insert(storeOrders)
          .values({
            code: orderCode(), userId, subtotalCents: subtotal, shippingCents: shipping, totalCents: subtotal + shipping,
            fulfillment: dto.fulfillment, recipient: dto.recipient, phone: dto.phone,
            city: delivery ? dto.city! : null, address: delivery ? dto.address! : null, reference: delivery && dto.reference ? dto.reference : null,
            expiresAt: new Date(Date.now() + STORE_HOLD_MINUTES * 60_000), idempotencyKey: key ?? null,
          })
          .returning();
        await tx.insert(storeOrderItems).values(
          dto.items.map((i) => {
            const { product, variant } = byId.get(i.variantId)!;
            return { orderId: order.id, variantId: i.variantId, productName: product.name, size: variant.size, color: variant.color, quantity: i.quantity, unitPriceCents: product.priceCents };
          }),
        );
        return order.id;
      });
      await this.cache.invalidate(CACHE_SPACE);
      return this.orderFor(userId, id);
    } catch (err) {
      if (key && pgCode(err) === '23505') {
        const [prev] = await this.db.select({ id: storeOrders.id }).from(storeOrders).where(and(eq(storeOrders.userId, userId), eq(storeOrders.idempotencyKey, key)));
        if (prev) return this.orderFor(userId, prev.id);
      }
      throw err;
    }
  }

  /** Solo el dueño ve su pedido (otra persona recibe 404). */
  async orderFor(userId: string, id: string) {
    const [o] = await this.db.select().from(storeOrders).where(and(eq(storeOrders.id, id), eq(storeOrders.userId, userId)));
    if (!o) throw NotFound('Pedido');
    return this.view(o);
  }

  private async view(o: OrderRow) {
    const items = await this.db
      .select({ variantId: storeOrderItems.variantId, name: storeOrderItems.productName, size: storeOrderItems.size, color: storeOrderItems.color, quantity: storeOrderItems.quantity, unitPriceCents: storeOrderItems.unitPriceCents, slug: products.slug, image: products.image })
      .from(storeOrderItems)
      .innerJoin(productVariants, eq(storeOrderItems.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(eq(storeOrderItems.orderId, o.id))
      .orderBy(asc(storeOrderItems.productName));
    return {
      id: o.id, code: o.code, status: o.status, subtotalCents: o.subtotalCents, shippingCents: o.shippingCents, totalCents: o.totalCents, currency: o.currency,
      fulfillment: o.fulfillment, recipient: o.recipient, phone: o.phone, city: o.city, address: o.address, reference: o.reference,
      pickup: o.fulfillment === 'pickup' ? PICKUP : null,
      expiresAt: o.expiresAt, paidAt: o.paidAt, createdAt: o.createdAt, items,
    };
  }

  async myOrders(userId: string) {
    const rows = await this.db.select().from(storeOrders).where(and(eq(storeOrders.userId, userId), ne(storeOrders.status, 'cancelled'))).orderBy(desc(storeOrders.createdAt)).limit(50);
    return Promise.all(rows.map((o) => this.view(o)));
  }

  async cancel(userId: string, id: string): Promise<void> {
    const released = await this.db.transaction(async (tx) => {
      const [o] = await tx.update(storeOrders).set({ status: 'cancelled' }).where(and(eq(storeOrders.id, id), eq(storeOrders.userId, userId), eq(storeOrders.status, 'pending'))).returning({ id: storeOrders.id });
      if (o) {
        await this.release(tx, o.id);
        return true;
      }
      const [current] = await tx.select({ status: storeOrders.status }).from(storeOrders).where(and(eq(storeOrders.id, id), eq(storeOrders.userId, userId)));
      if (!current) throw NotFound('Pedido');
      if (current.status === 'paid') throw Conflict('order_paid', 'Este pedido ya está pagado. Escríbenos si necesitas ayuda.');
      return false;
    });
    if (released) await this.cache.invalidate(CACHE_SPACE);
  }

  /** Devuelve el stock de un pedido. Una sola vez por pedido: justo después de sacarlo de `pending`. */
  private async release(tx: Tx, orderId: string): Promise<void> {
    await tx.execute(sql`UPDATE product_variants v SET stock = v.stock + i.quantity, updated_at = now() FROM store_order_items i WHERE i.order_id = ${orderId} AND i.variant_id = v.id`);
  }

  async expireStale(): Promise<number> {
    const n = await this.db.transaction(async (tx) => {
      const due = await tx.select({ id: storeOrders.id }).from(storeOrders).where(and(eq(storeOrders.status, 'pending'), lt(storeOrders.expiresAt, new Date()))).orderBy(asc(storeOrders.expiresAt)).limit(200).for('update', { skipLocked: true });
      for (const o of due) {
        await tx.update(storeOrders).set({ status: 'expired' }).where(eq(storeOrders.id, o.id));
        await this.release(tx, o.id);
      }
      return due.length;
    });
    if (n) await this.cache.invalidate(CACHE_SPACE);
    return n;
  }

  // ---- Pago ----

  async startPayment(userId: string, id: string): Promise<{ action: PaymentAction | { type: 'done' }; order: Awaited<ReturnType<StoreService['orderFor']>> }> {
    const [o] = await this.db.select().from(storeOrders).where(and(eq(storeOrders.id, id), eq(storeOrders.userId, userId)));
    if (!o) throw NotFound('Pedido');
    if (o.status === 'paid') return { action: { type: 'done' }, order: await this.view(o) };
    this.assertPayable(o);
    const { ref, action } = await this.payments.start({ orderId: o.id, code: o.code, amountCents: o.totalCents, currency: o.currency, description: `Tienda Mi Viejo (${o.code})` });
    await this.db.update(storeOrders).set({ paymentProvider: this.payments.name, paymentRef: ref }).where(and(eq(storeOrders.id, o.id), eq(storeOrders.status, 'pending')));
    return { action, order: await this.orderFor(userId, id) };
  }

  async simulatedConfirm(userId: string, id: string, outcome: 'approved' | 'rejected') {
    if (this.payments.name !== 'simulated') throw NotFound();
    const [o] = await this.db.select().from(storeOrders).where(and(eq(storeOrders.id, id), eq(storeOrders.userId, userId)));
    if (!o) throw NotFound('Pedido');
    if (o.status !== 'paid') {
      this.assertPayable(o);
      if (o.paymentProvider !== 'simulated' || !o.paymentRef) throw Conflict('payment_not_started', 'Primero inicia el pago.');
      if (outcome === 'rejected') {
        await this.audit.record({ actorId: userId, action: 'store_order.payment_rejected', entity: 'store_order', entityId: o.id });
        throw new ApiError(HttpStatus.PAYMENT_REQUIRED, 'payment_rejected', 'El pago fue rechazado. Tu pedido sigue reservado: puedes intentarlo de nuevo.');
      }
      await this.confirmPaid(o.id, 'simulated', o.paymentRef, o.totalCents);
    }
    return this.orderFor(userId, id);
  }

  private assertPayable(o: OrderRow): void {
    if (o.status === 'cancelled') throw Conflict('order_cancelled', 'Este pedido fue cancelado. Vuelve a armar tu bolsa.');
    if (o.status === 'expired' || o.expiresAt <= new Date()) throw Conflict('order_expired', 'Tu reserva venció y los productos se liberaron. Vuelve a armar tu bolsa.');
  }

  /** Confirma el pago: idempotente y condicionado a `pending` + mismo proveedor, referencia y monto (punto de entrada del webhook real). */
  async confirmPaid(orderId: string, provider: string, ref: string, amountCents: number): Promise<{ confirmed: boolean }> {
    const result = await this.db.transaction(async (tx) => {
      const [o] = await tx
        .update(storeOrders)
        .set({ status: 'paid', paidAt: new Date() })
        .where(and(eq(storeOrders.id, orderId), eq(storeOrders.status, 'pending'), eq(storeOrders.paymentProvider, provider), eq(storeOrders.paymentRef, ref), eq(storeOrders.totalCents, amountCents)))
        .returning();
      if (!o) {
        const [current] = await tx.select().from(storeOrders).where(eq(storeOrders.id, orderId));
        if (current?.status === 'paid' && current.paymentRef === ref) return null;
        return { unmatched: current?.status ?? 'missing' } as const;
      }
      await this.audit.record({ actorId: o.userId, action: 'store_order.paid', entity: 'store_order', entityId: o.id, meta: { provider, totalCents: o.totalCents, fulfillment: o.fulfillment } }, tx);
      return { order: o };
    });
    if (!result) return { confirmed: false };
    if ('unmatched' in result) {
      await this.audit.record({ action: 'store_order.payment_unmatched', entity: 'store_order', entityId: orderId, meta: { provider, status: result.unmatched, amountCents } });
      throw Conflict('payment_unmatched', 'No pudimos aplicar el pago a este pedido. Escríbenos para revisarlo.');
    }
    await this.notifyPaid(result.order);
    return { confirmed: true };
  }

  private async notifyPaid(o: OrderRow): Promise<void> {
    const [user] = await this.db.select().from(users).where(eq(users.id, o.userId));
    if (!user) return;
    const items = await this.db.select().from(storeOrderItems).where(eq(storeOrderItems.orderId, o.id)).orderBy(asc(storeOrderItems.productName));
    await this.queue.mail({
      template: 'store-order',
      to: user.email,
      data: {
        name: user.fullName,
        order: o.code,
        items: items.map((i) => `${i.quantity} × ${label(i.productName, i)}`),
        total: money(o.totalCents),
        delivery: o.fulfillment === 'pickup' ? `Recojo: ${PICKUP.place}. ${PICKUP.hours}` : `Envío a ${o.address}, ${o.city}.`,
        link: `${this.env.FRONTEND_URL}/mis-compras/`,
      },
    });
  }
}

/** «Polera Mi Viejo · Negro · M» (sin las partes vacías). */
export const label = (name: string, v: { size: string; color: string }) => [name, v.color, v.size].filter(Boolean).join(' · ');

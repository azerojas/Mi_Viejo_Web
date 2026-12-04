import { HttpStatus, Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { randomBytes, randomInt } from 'node:crypto';
import { ApiError, BadRequest, Conflict, NotFound } from '../../common/errors';
import { todayInBolivia } from '../../common/media';
import { ENV, Env } from '../../config/env';
import { InjectDb, pgCode, type Db, type Tx } from '../../db/database';
import { events, orderItems, orders, tickets, ticketTypes, users } from '../../db/schema';
import { CacheService } from '../../infra/cache';
import { JobQueue } from '../../infra/queue';
import { AuditService } from '../audit/audit.service';
import { PAYMENT_PROVIDER, type PaymentAction, type PaymentProvider } from './payments';
import type { CreateOrderDto } from './shop.schemas';

/** Minutos que una reserva retiene las entradas mientras se paga. */
export const HOLD_MINUTES = 10;
/** Entradas como máximo por persona y evento (pagadas + en reserva): frena a los revendedores. */
export const MAX_PER_PERSON = 10;
const CACHE_SPACE = 'tickets';
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

type EventRow = typeof events.$inferSelect;
type OrderRow = typeof orders.$inferSelect;

export const money = (cents: number) => `Bs ${(cents / 100).toFixed(2)}`;
const orderCode = () => `MV-${Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')}`;
/** Código del QR: 128 bits aleatorios. Imposible de adivinar; se valida contra la BD en la puerta. */
const ticketCode = () => randomBytes(16).toString('base64url');
const eventSummary = (e: EventRow) => ({ slug: e.slug, title: e.title, date: e.date, time: e.time, place: e.place, address: e.address, image: e.image });

@Injectable()
export class ShopService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Shop');
  private timer?: NodeJS.Timeout;

  constructor(
    @InjectDb() private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    @Inject(PAYMENT_PROVIDER) private readonly payments: PaymentProvider,
    private readonly cache: CacheService,
    private readonly queue: JobQueue,
    private readonly audit: AuditService,
  ) {}

  /** Cada minuto vence las reservas sin pagar. Seguro con varias réplicas: cada orden la toma una sola (SKIP LOCKED). */
  onModuleInit(): void {
    if (this.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => this.expireStale().catch((err) => this.log.error({ err }, 'No se pudieron vencer las reservas')), 60_000);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  // ---- Catálogo (público) ----

  /**
   * Página «Entradas»: los eventos publicados que no pasaron y tienen entradas, con el precio más bajo y lo que queda.
   * Los agotados también salen (marcados), para que nadie piense que el evento desapareció.
   */
  async onSale() {
    return this.cache.wrap(CACHE_SPACE, 'index', 5, async () => {
      const rows = await this.db
        .select({ event: events, type: ticketTypes })
        .from(ticketTypes)
        .innerJoin(events, eq(ticketTypes.eventId, events.id))
        .where(and(eq(events.published, true), or(isNull(events.date), gte(events.date, todayInBolivia()))));
      const byEvent = new Map<string, { event: EventRow; types: (typeof ticketTypes.$inferSelect)[] }>();
      for (const { event, type } of rows) {
        const entry = byEvent.get(event.id) ?? { event, types: [] };
        entry.types.push(type);
        byEvent.set(event.id, entry);
      }
      const list = [...byEvent.values()].map(({ event, types }) => {
        const open = types.filter((t) => t.salesOpen && t.sold < t.capacity);
        const prices = (open.length ? open : types).map((t) => t.priceCents);
        return {
          event: eventSummary(event),
          onSale: open.length > 0,
          fromCents: Math.min(...prices),
          available: open.reduce((sum, t) => sum + (t.capacity - t.sold), 0),
          types: types.length,
        };
      });
      // Por fecha, los que aún no tienen fecha al final.
      list.sort((a, b) => (a.event.date ?? '9999').localeCompare(b.event.date ?? '9999'));
      return { events: list };
    });
  }

  /** Tipos de entrada de un evento con lo que queda. Caché corta: la disponibilidad real se valida al reservar. */
  async ticketTypesFor(slug: string) {
    const found = await this.cache.wrap(CACHE_SPACE, `event:${slug}`, 5, async () => {
      const [event] = await this.db.select().from(events).where(and(eq(events.slug, slug), eq(events.published, true)));
      if (!event) return null;
      const rows = await this.db.select().from(ticketTypes).where(eq(ticketTypes.eventId, event.id)).orderBy(asc(ticketTypes.sortOrder), asc(ticketTypes.priceCents));
      const past = !!event.date && event.date < todayInBolivia();
      return {
        event: eventSummary(event),
        onSale: !past && rows.some((t) => t.salesOpen && t.sold < t.capacity),
        maxPerPerson: MAX_PER_PERSON,
        holdMinutes: HOLD_MINUTES,
        types: rows.map((t) => ({
          id: t.id, name: t.name, description: t.description, priceCents: t.priceCents, currency: 'BOB',
          available: Math.max(0, t.capacity - t.sold), maxPerOrder: t.maxPerOrder, salesOpen: t.salesOpen && !past,
        })),
      };
    });
    if (!found) throw NotFound('Evento');
    return found;
  }

  // ---- Órdenes ----

  /**
   * Reserva entradas. Todo en una transacción:
   * 1. La misma `Idempotency-Key` devuelve la orden ya creada (un doble clic o un reintento no compra dos veces).
   * 2. Bloquea la fila del usuario: sus compras se procesan de a una (el tope por persona no se puede saltar en paralelo).
   * 3. Cancela su reserva anterior sin pagar para el mismo evento (un solo carrito por evento) y devuelve ese cupo.
   * 4. Retiene cada tipo con un único UPDATE condicionado (`sold + n <= capacity`): sin sobreventa aunque compren 1000 a la vez.
   * 5. El precio sale de la BD y queda congelado en la orden. El cliente nunca envía precios.
   */
  async createOrder(userId: string, dto: CreateOrderDto, key?: string) {
    try {
      const id = await this.db.transaction(async (tx) => {
        if (key) {
          const [prev] = await tx.select({ id: orders.id }).from(orders).where(and(eq(orders.userId, userId), eq(orders.idempotencyKey, key)));
          if (prev) return prev.id;
        }
        await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');

        const [event] = await tx.select().from(events).where(and(eq(events.slug, dto.event), eq(events.published, true)));
        if (!event) throw NotFound('Evento');
        if (event.date && event.date < todayInBolivia()) throw Conflict('event_past', 'Este evento ya pasó.');

        const stale = await tx.update(orders).set({ status: 'cancelled' }).where(and(eq(orders.userId, userId), eq(orders.eventId, event.id), eq(orders.status, 'pending'))).returning({ id: orders.id });
        for (const o of stale) await this.release(tx, o.id);

        const ids = dto.items.map((i) => i.ticketTypeId);
        const types = await tx.select().from(ticketTypes).where(and(eq(ticketTypes.eventId, event.id), inArray(ticketTypes.id, ids)));
        const byId = new Map(types.map((t) => [t.id, t]));
        let wanted = 0;
        for (const item of dto.items) {
          const t = byId.get(item.ticketTypeId);
          if (!t || !t.salesOpen) throw Conflict('ticket_type_unavailable', 'Ese tipo de entrada ya no está a la venta.');
          if (item.quantity > t.maxPerOrder) throw BadRequest('too_many_tickets', `Puedes comprar hasta ${t.maxPerOrder} entradas «${t.name}» por compra.`);
          wanted += item.quantity;
        }

        const [{ owned }] = await tx
          .select({ owned: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int` })
          .from(orderItems)
          .innerJoin(orders, eq(orderItems.orderId, orders.id))
          .where(and(eq(orders.userId, userId), eq(orders.eventId, event.id), eq(orders.status, 'paid')));
        if (owned + wanted > MAX_PER_PERSON) {
          throw Conflict('limit_per_person', owned ? `Puedes tener hasta ${MAX_PER_PERSON} entradas para este evento y ya tienes ${owned}.` : `Puedes comprar hasta ${MAX_PER_PERSON} entradas por evento.`);
        }

        let total = 0;
        for (const item of dto.items) {
          const t = byId.get(item.ticketTypeId)!;
          const [held] = await tx
            .update(ticketTypes)
            .set({ sold: sql`${ticketTypes.sold} + ${item.quantity}` })
            .where(and(eq(ticketTypes.id, t.id), eq(ticketTypes.salesOpen, true), sql`${ticketTypes.sold} + ${item.quantity} <= ${ticketTypes.capacity}`))
            .returning({ id: ticketTypes.id });
          if (!held) throw Conflict('sold_out', `No quedan suficientes entradas «${t.name}».`);
          total += t.priceCents * item.quantity;
        }

        const [order] = await tx
          .insert(orders)
          .values({ code: orderCode(), userId, eventId: event.id, totalCents: total, expiresAt: new Date(Date.now() + HOLD_MINUTES * 60_000), idempotencyKey: key ?? null })
          .returning();
        await tx.insert(orderItems).values(dto.items.map((i) => ({ orderId: order.id, ticketTypeId: i.ticketTypeId, quantity: i.quantity, unitPriceCents: byId.get(i.ticketTypeId)!.priceCents })));
        return order.id;
      });
      await this.cache.invalidate(CACHE_SPACE);
      return this.orderFor(userId, id);
    } catch (err) {
      // Dos peticiones con la misma clave a la vez: una crea la orden, la otra la devuelve.
      if (key && pgCode(err) === '23505') {
        const [prev] = await this.db.select({ id: orders.id }).from(orders).where(and(eq(orders.userId, userId), eq(orders.idempotencyKey, key)));
        if (prev) return this.orderFor(userId, prev.id);
      }
      throw err;
    }
  }

  /** Solo el dueño ve su orden: se busca por id y usuario a la vez (otra persona recibe 404, no 403). */
  async orderFor(userId: string, id: string) {
    const [row] = await this.db.select({ order: orders, event: events }).from(orders).innerJoin(events, eq(orders.eventId, events.id)).where(and(eq(orders.id, id), eq(orders.userId, userId)));
    if (!row) throw NotFound('Compra');
    return this.view(row.order, row.event);
  }

  private async view(o: OrderRow, e: EventRow) {
    const [items, issued] = await Promise.all([
      this.db
        .select({ ticketTypeId: orderItems.ticketTypeId, name: ticketTypes.name, quantity: orderItems.quantity, unitPriceCents: orderItems.unitPriceCents })
        .from(orderItems)
        .innerJoin(ticketTypes, eq(orderItems.ticketTypeId, ticketTypes.id))
        .where(eq(orderItems.orderId, o.id))
        .orderBy(asc(ticketTypes.sortOrder)),
      o.status === 'paid' ? this.ticketsWhere(eq(tickets.orderId, o.id)) : Promise.resolve([]),
    ]);
    return {
      id: o.id, code: o.code, status: o.status, totalCents: o.totalCents, currency: o.currency,
      expiresAt: o.expiresAt, paidAt: o.paidAt, createdAt: o.createdAt, event: eventSummary(e), items, tickets: issued,
    };
  }

  async myOrders(userId: string) {
    const rows = await this.db.select({ order: orders, event: events }).from(orders).innerJoin(events, eq(orders.eventId, events.id)).where(and(eq(orders.userId, userId), ne(orders.status, 'cancelled'))).orderBy(desc(orders.createdAt)).limit(50);
    return Promise.all(rows.map((r) => this.view(r.order, r.event)));
  }

  async myTickets(userId: string) {
    return this.ticketsWhere(and(eq(tickets.userId, userId), ne(tickets.status, 'void')));
  }

  private async ticketsWhere(where: ReturnType<typeof and>) {
    const rows = await this.db
      .select({ id: tickets.id, code: tickets.code, status: tickets.status, usedAt: tickets.usedAt, type: ticketTypes.name, orderCode: orders.code, event: events })
      .from(tickets)
      .innerJoin(ticketTypes, eq(tickets.ticketTypeId, ticketTypes.id))
      .innerJoin(orders, eq(tickets.orderId, orders.id))
      .innerJoin(events, eq(tickets.eventId, events.id))
      .where(where)
      .orderBy(sql`${events.date} ASC NULLS LAST`, asc(tickets.createdAt));
    return rows.map((r) => ({ id: r.id, code: r.code, status: r.status, usedAt: r.usedAt, type: r.type, orderCode: r.orderCode, event: eventSummary(r.event) }));
  }

  /** Cancelar una reserva sin pagar devuelve las entradas. Repetirlo no hace nada; una compra pagada no se cancela aquí. */
  async cancel(userId: string, id: string): Promise<void> {
    const released = await this.db.transaction(async (tx) => {
      const [o] = await tx.update(orders).set({ status: 'cancelled' }).where(and(eq(orders.id, id), eq(orders.userId, userId), eq(orders.status, 'pending'))).returning({ id: orders.id });
      if (o) {
        await this.release(tx, o.id);
        return true;
      }
      const [current] = await tx.select({ status: orders.status }).from(orders).where(and(eq(orders.id, id), eq(orders.userId, userId)));
      if (!current) throw NotFound('Compra');
      if (current.status === 'paid') throw Conflict('order_paid', 'Esta compra ya está pagada. Escríbenos si necesitas ayuda.');
      return false;
    });
    if (released) await this.cache.invalidate(CACHE_SPACE);
  }

  /** Devuelve al cupo las entradas de una orden. Se llama una sola vez por orden: tras pasarla de `pending` a otro estado. */
  private async release(tx: Tx, orderId: string): Promise<void> {
    await tx.execute(sql`UPDATE ticket_types t SET sold = t.sold - i.quantity, updated_at = now() FROM order_items i WHERE i.order_id = ${orderId} AND i.ticket_type_id = t.id`);
  }

  /** Vence las reservas que pasaron su plazo. Devuelve cuántas venció. */
  async expireStale(): Promise<number> {
    const n = await this.db.transaction(async (tx) => {
      const due = await tx.select({ id: orders.id }).from(orders).where(and(eq(orders.status, 'pending'), lt(orders.expiresAt, new Date()))).orderBy(asc(orders.expiresAt)).limit(200).for('update', { skipLocked: true });
      for (const o of due) {
        await tx.update(orders).set({ status: 'expired' }).where(eq(orders.id, o.id));
        await this.release(tx, o.id);
      }
      return due.length;
    });
    if (n) await this.cache.invalidate(CACHE_SPACE);
    return n;
  }

  // ---- Pago ----

  /** Abre el pago con el proveedor configurado. Una compra gratuita (total 0) se confirma directamente. */
  async startPayment(userId: string, id: string): Promise<{ action: PaymentAction | { type: 'done' }; order: Awaited<ReturnType<ShopService['orderFor']>> }> {
    const [o] = await this.db.select().from(orders).where(and(eq(orders.id, id), eq(orders.userId, userId)));
    if (!o) throw NotFound('Compra');
    if (o.status === 'paid') return { action: { type: 'done' }, order: await this.orderFor(userId, id) };
    this.assertPayable(o);
    if (o.totalCents === 0) {
      await this.db.update(orders).set({ paymentProvider: 'free', paymentRef: o.id }).where(eq(orders.id, o.id));
      await this.confirmPaid(o.id, 'free', o.id, 0);
      return { action: { type: 'done' }, order: await this.orderFor(userId, id) };
    }
    const [event] = await this.db.select({ title: events.title }).from(events).where(eq(events.id, o.eventId));
    const { ref, action } = await this.payments.start({ orderId: o.id, code: o.code, amountCents: o.totalCents, currency: o.currency, description: `Entradas ${event?.title ?? ''} (${o.code})` });
    await this.db.update(orders).set({ paymentProvider: this.payments.name, paymentRef: ref }).where(and(eq(orders.id, o.id), eq(orders.status, 'pending')));
    return { action, order: await this.orderFor(userId, id) };
  }

  /** Pantalla de pago de prueba: solo existe con el proveedor simulado, y solo el dueño confirma su propia orden. */
  async simulatedConfirm(userId: string, id: string, outcome: 'approved' | 'rejected') {
    if (this.payments.name !== 'simulated') throw NotFound();
    const [o] = await this.db.select().from(orders).where(and(eq(orders.id, id), eq(orders.userId, userId)));
    if (!o) throw NotFound('Compra');
    if (o.status !== 'paid') {
      this.assertPayable(o);
      if (o.paymentProvider !== 'simulated' || !o.paymentRef) throw Conflict('payment_not_started', 'Primero inicia el pago.');
      if (outcome === 'rejected') {
        await this.audit.record({ actorId: userId, action: 'order.payment_rejected', entity: 'order', entityId: o.id });
        throw new ApiError(HttpStatus.PAYMENT_REQUIRED, 'payment_rejected', 'El pago fue rechazado. Tu reserva sigue vigente: puedes intentarlo de nuevo.');
      }
      await this.confirmPaid(o.id, 'simulated', o.paymentRef, o.totalCents);
    }
    return this.orderFor(userId, id);
  }

  private assertPayable(o: OrderRow): void {
    if (o.status === 'cancelled') throw Conflict('order_cancelled', 'Esta reserva fue cancelada. Vuelve a elegir tus entradas.');
    if (o.status === 'expired' || o.expiresAt <= new Date()) throw Conflict('order_expired', 'Tu reserva venció y las entradas se liberaron. Vuelve a elegirlas.');
  }

  /**
   * Confirma el pago y emite las entradas. Idempotente y a prueba de carreras: el UPDATE exige `pending`, el mismo
   * proveedor, la misma referencia y el mismo monto; si el proveedor avisa dos veces, la segunda no emite nada.
   * Es el punto de entrada para el webhook del proveedor real.
   */
  async confirmPaid(orderId: string, provider: string, ref: string, amountCents: number): Promise<{ issued: number }> {
    const result = await this.db.transaction(async (tx) => {
      const [o] = await tx
        .update(orders)
        .set({ status: 'paid', paidAt: new Date() })
        .where(and(eq(orders.id, orderId), eq(orders.status, 'pending'), eq(orders.paymentProvider, provider), eq(orders.paymentRef, ref), eq(orders.totalCents, amountCents)))
        .returning();
      if (!o) {
        const [current] = await tx.select().from(orders).where(eq(orders.id, orderId));
        if (current?.status === 'paid' && current.paymentRef === ref) return null;
        return { unmatched: current?.status ?? 'missing' } as const;
      }
      const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, o.id));
      const rows = items.flatMap((i) => Array.from({ length: i.quantity }, () => ({ code: ticketCode(), orderId: o.id, ticketTypeId: i.ticketTypeId, eventId: o.eventId, userId: o.userId })));
      await tx.insert(tickets).values(rows);
      await this.audit.record({ actorId: o.userId, action: 'order.paid', entity: 'order', entityId: o.id, meta: { provider, totalCents: o.totalCents, tickets: rows.length } }, tx);
      return { order: o, count: rows.length };
    });
    if (!result) return { issued: 0 };
    if ('unmatched' in result) {
      // Un pago real que llega con la reserva vencida o con otro monto necesita revisión (y quizá devolución): queda registrado.
      await this.audit.record({ action: 'order.payment_unmatched', entity: 'order', entityId: orderId, meta: { provider, status: result.unmatched, amountCents } });
      throw Conflict('payment_unmatched', 'No pudimos aplicar el pago a esta reserva. Escríbenos para revisarlo.');
    }
    await this.notifyTickets(result.order, result.count);
    return { issued: result.count };
  }

  private async notifyTickets(o: OrderRow, count: number): Promise<void> {
    const [row] = await this.db.select({ user: users, event: events }).from(users).innerJoin(orders, eq(orders.userId, users.id)).innerJoin(events, eq(orders.eventId, events.id)).where(eq(orders.id, o.id));
    if (!row) return;
    await this.queue.mail({
      template: 'tickets',
      to: row.user.email,
      data: { name: row.user.fullName, event: row.event.title, date: row.event.date ?? 'Fecha por confirmar', place: row.event.place, order: o.code, count, total: money(o.totalCents), link: `${this.env.FRONTEND_URL}/mis-compras/` },
    });
  }
}

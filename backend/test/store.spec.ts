import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { products, productVariants, storeOrders } from '../src/db/schema';
import { TokenService } from '../src/modules/auth/token.service';
import { StoreService } from '../src/modules/store/store.service';
import { createTestApp, createUser, type TestApp } from './setup';

const API = '/api/v1';

describe('Tienda de ropa y accesorios', () => {
  let t: TestApp;
  let http: ReturnType<typeof request>;
  let tokens: TokenService;
  let store: StoreService;
  let poleraM: string;
  let poleraL: string;
  let gorra: string;
  let buyer: { id: string };
  let other: { id: string };
  const auth = (u: { id: string }) => `Bearer ${tokens.signAccess({ id: u.id, role: 'fraterno' })}`;
  const PICKUP = { fulfillment: 'pickup', recipient: 'Ana Mamani', phone: '+591 70000000' };
  const DELIVERY = { fulfillment: 'delivery', recipient: 'Ana Mamani', phone: '+591 70000000', city: 'La Paz', address: 'Av. Siempre Viva 123' };

  beforeAll(async () => {
    t = await createTestApp();
    http = request(t.app.getHttpServer());
    tokens = t.app.get(TokenService);
    store = t.app.get(StoreService);
    const [polera, cap] = await t.db.insert(products).values([
      { slug: 'polera', name: 'Polera', category: 'ropa', priceCents: 9_000, sortOrder: 1 },
      { slug: 'gorra', name: 'Gorra', category: 'accesorios', priceCents: 7_000, sortOrder: 2 },
    ]).returning();
    await t.db.insert(products).values({ slug: 'oculto', name: 'Oculto', category: 'ropa', priceCents: 1_000, published: false });
    const [m, l, g] = await t.db.insert(productVariants).values([
      { productId: polera.id, size: 'M', color: 'Negro', stock: 10 },
      { productId: polera.id, size: 'L', color: 'Negro', stock: 3 },
      { productId: cap.id, color: 'Cobre', stock: 20 },
    ]).returning();
    poleraM = m.id;
    poleraL = l.id;
    gorra = g.id;
    buyer = await createUser(t.db, { email: 'ropa@ejemplo.com', role: 'fraterno' });
    other = await createUser(t.db, { email: 'otra-ropa@ejemplo.com', role: 'fraterno' });
  });
  afterAll(() => t.close());

  const order = (u: { id: string }, items: { variantId: string; quantity: number }[], extra: object = PICKUP, key?: string) => {
    const req = http.post(`${API}/store/orders`).set('Authorization', auth(u));
    if (key) req.set('Idempotency-Key', key);
    return req.send({ items, ...extra });
  };
  const stock = async (id: string) => (await t.db.select({ stock: productVariants.stock }).from(productVariants).where(eq(productVariants.id, id)))[0].stock;

  it('el catálogo es público y no muestra lo no publicado; pedir exige cuenta', async () => {
    const res = await http.get(`${API}/store/products`).expect(200);
    expect(res.body.products.map((p: { slug: string }) => p.slug)).toEqual(['polera', 'gorra']);
    expect(res.body.products[0]).toMatchObject({ priceCents: 9_000, available: 13 });
    expect(res.body.products[0].variants).toHaveLength(2);
    await http.get(`${API}/store/products/oculto`).expect(404);
    const delivery = await http.get(`${API}/store/delivery`).expect(200);
    expect(delivery.body.cities.find((c: { name: string }) => c.name === 'La Paz').cents).toBe(3_500);
    await http.post(`${API}/store/orders`).send({ items: [{ variantId: poleraM, quantity: 1 }], ...PICKUP }).expect(401);
  });

  it('valida entrega y no acepta precios del cliente', async () => {
    await order(buyer, [{ variantId: poleraM, quantity: 1 }], { ...DELIVERY, city: undefined }).expect(400);
    await order(buyer, [{ variantId: poleraM, quantity: 1 }], { ...DELIVERY, address: undefined }).expect(400);
    await order(buyer, [{ variantId: poleraM, quantity: 1 }], { ...DELIVERY, city: 'Narnia' }).expect(400);
    await order(buyer, [{ variantId: poleraM, quantity: 1, priceCents: 1 } as never]).expect(400);
    await order(buyer, [{ variantId: poleraM, quantity: 1 }], { ...PICKUP, shippingCents: 0 }).expect(400);
  });

  it('pedido con envío: reserva → pago → correo; idempotente y sin doble cobro', async () => {
    const key = 'ropa-1-abcdefghijklmn';
    const res = await order(buyer, [{ variantId: poleraM, quantity: 2 }, { variantId: gorra, quantity: 1 }], DELIVERY, key).expect(201);
    expect(res.body).toMatchObject({ status: 'pending', subtotalCents: 25_000, shippingCents: 3_500, totalCents: 28_500, fulfillment: 'delivery', city: 'La Paz' });
    expect(res.body.code).toMatch(/^TD-[2-9A-Z]{8}$/);
    expect(res.body.items).toHaveLength(2);
    const again = await order(buyer, [{ variantId: poleraM, quantity: 2 }, { variantId: gorra, quantity: 1 }], DELIVERY, key).expect(201);
    expect(again.body.id).toBe(res.body.id);
    expect(await stock(poleraM)).toBe(8);

    await http.post(`${API}/store/payments/simulated/confirm`).set('Authorization', auth(buyer)).send({ orderId: res.body.id, outcome: 'approved' }).expect(409);
    await http.post(`${API}/store/orders/${res.body.id}/pay`).set('Authorization', auth(buyer)).expect(200);
    await http.post(`${API}/store/payments/simulated/confirm`).set('Authorization', auth(buyer)).send({ orderId: res.body.id, outcome: 'rejected' }).expect(402);
    const paid = await http.post(`${API}/store/payments/simulated/confirm`).set('Authorization', auth(buyer)).send({ orderId: res.body.id, outcome: 'approved' }).expect(200);
    expect(paid.body.status).toBe('paid');
    await http.post(`${API}/store/payments/simulated/confirm`).set('Authorization', auth(buyer)).send({ orderId: res.body.id, outcome: 'approved' }).expect(200);
    await http.delete(`${API}/store/orders/${res.body.id}`).set('Authorization', auth(buyer)).expect(409);
    expect(await stock(poleraM)).toBe(8);

    const mine = await http.get(`${API}/store/orders`).set('Authorization', auth(buyer)).expect(200);
    expect(mine.body.map((o: { id: string }) => o.id)).toContain(res.body.id);
    await t.queue.drain();
    const mail = t.mailer.outbox.find((m) => m.template === 'store-order' && m.to === 'ropa@ejemplo.com');
    expect(mail?.data).toMatchObject({ total: 'Bs 285.00', items: ['1 × Gorra · Cobre', '2 × Polera · Negro · M'] });
  });

  it('pedido con recojo: sin costo de envío ni dirección guardada', async () => {
    const res = await order(buyer, [{ variantId: gorra, quantity: 1 }], { ...PICKUP, address: 'no se guarda' }).expect(201);
    expect(res.body).toMatchObject({ shippingCents: 0, totalCents: 7_000, address: null, city: null });
    expect(res.body.pickup.place).toBeTruthy();
  });

  it('cada quien ve solo lo suyo; un pedido nuevo reemplaza al anterior sin pagar', async () => {
    const res = await order(other, [{ variantId: gorra, quantity: 2 }]).expect(201);
    await http.get(`${API}/store/orders/${res.body.id}`).set('Authorization', auth(buyer)).expect(404);
    await http.post(`${API}/store/orders/${res.body.id}/pay`).set('Authorization', auth(buyer)).expect(404);
    await http.delete(`${API}/store/orders/${res.body.id}`).set('Authorization', auth(buyer)).expect(404);
    const before = await stock(gorra);
    await order(other, [{ variantId: gorra, quantity: 1 }]).expect(201);
    expect(await stock(gorra)).toBe(before + 1);
    const [prev] = await t.db.select().from(storeOrders).where(eq(storeOrders.id, res.body.id));
    expect(prev.status).toBe('cancelled');
  });

  it('sin sobreventa: 8 personas a la vez por las 3 poleras L', async () => {
    const people = await Promise.all(Array.from({ length: 8 }, (_, i) => createUser(t.db, { email: `r${i}@ejemplo.com`, role: 'fraterno' })));
    const results = await Promise.all(people.map((p) => order(p, [{ variantId: poleraL, quantity: 1 }])));
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(results.filter((r) => r.status === 409).every((r) => r.body.code === 'out_of_stock')).toBe(true);
    expect(await stock(poleraL)).toBe(0);
  });

  it('un pedido vencido devuelve el stock y ya no se puede pagar', async () => {
    const p = await createUser(t.db, { email: 'tarde-ropa@ejemplo.com', role: 'fraterno' });
    const res = await order(p, [{ variantId: poleraM, quantity: 3 }]).expect(201);
    await http.post(`${API}/store/orders/${res.body.id}/pay`).set('Authorization', auth(p)).expect(200);
    const before = await stock(poleraM);
    await t.db.update(storeOrders).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(storeOrders.id, res.body.id));
    const late = await http.post(`${API}/store/payments/simulated/confirm`).set('Authorization', auth(p)).send({ orderId: res.body.id, outcome: 'approved' }).expect(409);
    expect(late.body.code).toBe('order_expired');
    expect(await store.expireStale()).toBeGreaterThanOrEqual(1);
    expect(await stock(poleraM)).toBe(before + 3);
    const [o] = await t.db.select().from(storeOrders).where(eq(storeOrders.id, res.body.id));
    await expect(store.confirmPaid(o.id, 'simulated', o.paymentRef!, o.totalCents)).rejects.toMatchObject({ code: 'payment_unmatched' });
  });
});

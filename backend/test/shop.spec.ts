import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { events, orders, ticketTypes, tickets, users } from '../src/db/schema';
import { TokenService } from '../src/modules/auth/token.service';
import { ShopService } from '../src/modules/shop/shop.service';
import { createTestApp, createUser, type TestApp } from './setup';

const API = '/api/v1';
const linkToken = (link: string) => new URL(link).searchParams.get('token')!;

describe('Registro de fraternos', () => {
  let t: TestApp;
  let http: ReturnType<typeof request>;
  beforeAll(async () => {
    t = await createTestApp();
    http = request(t.app.getHttpServer());
  });
  afterAll(() => t.close());

  const REG = { fullName: 'Diego Flores', email: 'diego@ejemplo.com', phone: '+591 70000000', acceptTerms: true, returnTo: '/entradas/aniversario/' };

  it('registro → correo → contraseña → sesión; misma respuesta si el correo ya existe', async () => {
    const first = await http.post(`${API}/auth/register`).send(REG).expect(202);
    // Sin contraseña todavía: no se puede ingresar ni «apartar» la cuenta con una clave propia.
    await http.post(`${API}/auth/login`).send({ email: REG.email, password: 'cualquier-clave-1' }).expect(401);
    await t.queue.drain();
    const mail = t.mailer.outbox.find((m) => m.template === 'verify' && m.to === REG.email)!;
    const link = (mail.data as { link: string }).link;
    expect(new URL(link).searchParams.get('volver')).toBe('/entradas/aniversario/');

    const verified = await http.post(`${API}/auth/verify-email`).send({ token: linkToken(link), password: 'clave-fraterno-1' }).expect(200);
    expect(verified.body.user).toMatchObject({ role: 'fraterno', status: 'active' });
    expect(verified.headers['set-cookie']?.[0]).toMatch(/mv_rt=/);
    await http.post(`${API}/auth/verify-email`).send({ token: linkToken(link), password: 'otra-clave-12' }).expect(400);
    await http.post(`${API}/auth/login`).send({ email: REG.email, password: 'clave-fraterno-1' }).expect(200);

    // Correo ya registrado: la misma respuesta, sin cambiar la cuenta; a su dueño le llega un aviso.
    const again = await http.post(`${API}/auth/register`).send({ ...REG, fullName: 'Intruso' }).expect(202);
    expect(again.body).toEqual(first.body);
    await t.queue.drain();
    expect(t.mailer.outbox.some((m) => m.template === 'account-exists' && m.to === REG.email)).toBe(true);
    const [u] = await t.db.select().from(users).where(eq(users.email, REG.email));
    expect(u.fullName).toBe('Diego Flores');
  });

  it('valida términos, ruta de regreso y frena bots', async () => {
    await http.post(`${API}/auth/register`).send({ ...REG, email: 'a@ejemplo.com', acceptTerms: false }).expect(400);
    await http.post(`${API}/auth/register`).send({ ...REG, email: 'b@ejemplo.com', returnTo: 'https://malicioso.com' }).expect(400);
    await http.post(`${API}/auth/register`).send({ ...REG, email: 'bot@ejemplo.com', website: 'http://spam' }).expect(202);
    const [bot] = await t.db.select().from(users).where(eq(users.email, 'bot@ejemplo.com'));
    expect(bot).toBeUndefined();
  });

  it('un fraterno aprobado en «Únete» pasa a la comparsa con la misma cuenta', async () => {
    const admin = await createUser(t.db, { email: 'admin@ejemplo.com', password: 'clave-admin-12345', role: 'admin' });
    const auth = `Bearer ${t.app.get(TokenService).signAccess({ id: admin.id, role: 'admin' })}`;
    await http.post(`${API}/join-requests`).send({ name: 'Diego Flores', email: REG.email, phone: '70000000', filial: 'Cochabamba', experiencia: 'Ninguna', consentimiento: true }).expect(202);
    const list = await http.get(`${API}/admin/join-requests`).set('Authorization', auth).expect(200);
    await http.post(`${API}/admin/join-requests/${list.body.items[0].id}/approve`).set('Authorization', auth).send({}).expect(201);
    const all = await t.db.select().from(users).where(eq(users.email, REG.email));
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ role: 'member', status: 'active' });
  });
});

describe('Venta de entradas', () => {
  let t: TestApp;
  let http: ReturnType<typeof request>;
  let tokens: TokenService;
  let shop: ShopService;
  let general: string;
  let vip: string;
  let buyer: { id: string };
  let other: { id: string };
  const auth = (u: { id: string }) => `Bearer ${tokens.signAccess({ id: u.id, role: 'fraterno' })}`;

  beforeAll(async () => {
    t = await createTestApp();
    http = request(t.app.getHttpServer());
    tokens = t.app.get(TokenService);
    shop = t.app.get(ShopService);
    const [e] = await t.db.insert(events).values({ slug: 'aniversario', title: 'Aniversario', description: 'Fiesta', place: 'Salón', date: '2099-11-28' }).returning();
    const [g, v] = await t.db.insert(ticketTypes).values([
      { eventId: e.id, name: 'General', priceCents: 8_000, capacity: 100, sortOrder: 1 },
      { eventId: e.id, name: 'Preferencial', priceCents: 15_000, capacity: 5, sortOrder: 2 },
    ]).returning();
    general = g.id;
    vip = v.id;
    buyer = await createUser(t.db, { email: 'compra@ejemplo.com', role: 'fraterno' });
    other = await createUser(t.db, { email: 'otra@ejemplo.com', role: 'fraterno' });
  });
  afterAll(() => t.close());

  const order = (u: { id: string }, items: { ticketTypeId: string; quantity: number }[], key?: string) => {
    const req = http.post(`${API}/orders`).set('Authorization', auth(u));
    if (key) req.set('Idempotency-Key', key);
    return req.send({ event: 'aniversario', items });
  };
  const sold = async (id: string) => (await t.db.select({ sold: ticketTypes.sold }).from(ticketTypes).where(eq(ticketTypes.id, id)))[0].sold;

  it('cualquiera ve precios y cupos; comprar exige cuenta', async () => {
    const res = await http.get(`${API}/events/aniversario/tickets`).expect(200);
    expect(res.body.onSale).toBe(true);
    expect(res.body.types.map((x: { name: string; priceCents: number }) => [x.name, x.priceCents])).toEqual([['General', 8000], ['Preferencial', 15000]]);
    await http.post(`${API}/orders`).send({ event: 'aniversario', items: [{ ticketTypeId: general, quantity: 1 }] }).expect(401);
  });

  it('la página «Entradas» lista los eventos a la venta con su precio más bajo', async () => {
    const res = await http.get(`${API}/shop/events`).expect(200);
    const item = res.body.events.find((x: { event: { slug: string } }) => x.event.slug === 'aniversario');
    expect(item).toMatchObject({ onSale: true, fromCents: 8000, types: 2 });
    expect(item.available).toBeGreaterThan(0);
  });

  it('un evento con entradas no admite la inscripción gratuita', async () => {
    const res = await http.post(`${API}/events/aniversario/enrollments`).set('Authorization', auth(buyer)).expect(409);
    expect(res.body.code).toBe('tickets_required');
  });

  it('el precio lo pone el servidor: no se aceptan campos extra', async () => {
    await http.post(`${API}/orders`).set('Authorization', auth(buyer)).send({ event: 'aniversario', items: [{ ticketTypeId: general, quantity: 1, priceCents: 1 }] }).expect(400);
    await http.post(`${API}/orders`).set('Authorization', auth(buyer)).send({ event: 'aniversario', totalCents: 1, items: [{ ticketTypeId: general, quantity: 1 }] }).expect(400);
  });

  it('compra completa: reserva → pago de prueba → entradas con QR y correo', async () => {
    const key = 'compra-1-abcdefghijkl';
    const res = await order(buyer, [{ ticketTypeId: general, quantity: 2 }, { ticketTypeId: vip, quantity: 1 }], key).expect(201);
    expect(res.body).toMatchObject({ status: 'pending', totalCents: 31_000 });
    expect(res.body.code).toMatch(/^MV-[2-9A-Z]{8}$/);
    // Reintento con la misma clave: misma orden, sin retener más entradas.
    const again = await order(buyer, [{ ticketTypeId: general, quantity: 2 }, { ticketTypeId: vip, quantity: 1 }], key).expect(201);
    expect(again.body.id).toBe(res.body.id);
    expect(await sold(general)).toBe(2);

    // No se puede confirmar sin haber iniciado el pago.
    await http.post(`${API}/payments/simulated/confirm`).set('Authorization', auth(buyer)).send({ orderId: res.body.id, outcome: 'approved' }).expect(409);
    const pay = await http.post(`${API}/orders/${res.body.id}/pay`).set('Authorization', auth(buyer)).expect(200);
    expect(pay.body.action).toEqual({ type: 'simulated' });
    // Rechazado: la reserva sigue vigente.
    const rejected = await http.post(`${API}/payments/simulated/confirm`).set('Authorization', auth(buyer)).send({ orderId: res.body.id, outcome: 'rejected' }).expect(402);
    expect(rejected.body.code).toBe('payment_rejected');

    const paid = await http.post(`${API}/payments/simulated/confirm`).set('Authorization', auth(buyer)).send({ orderId: res.body.id, outcome: 'approved' }).expect(200);
    expect(paid.body.status).toBe('paid');
    expect(paid.body.tickets).toHaveLength(3);
    // Confirmar dos veces no emite más entradas.
    await http.post(`${API}/payments/simulated/confirm`).set('Authorization', auth(buyer)).send({ orderId: res.body.id, outcome: 'approved' }).expect(200);
    expect(await t.db.select().from(tickets).where(eq(tickets.orderId, res.body.id))).toHaveLength(3);

    const mine = await http.get(`${API}/me/tickets`).set('Authorization', auth(buyer)).expect(200);
    expect(mine.body).toHaveLength(3);
    expect(new Set(mine.body.map((x: { code: string }) => x.code)).size).toBe(3);
    expect(mine.body[0].code).toMatch(/^[\w-]{22}$/);
    await t.queue.drain();
    expect(t.mailer.outbox.find((m) => m.template === 'tickets' && m.to === 'compra@ejemplo.com')?.data).toMatchObject({ count: 3, total: 'Bs 310.00' });
  });

  it('cada quien ve y paga solo lo suyo (sin acceso a órdenes ajenas)', async () => {
    const res = await order(other, [{ ticketTypeId: general, quantity: 1 }]).expect(201);
    await http.get(`${API}/orders/${res.body.id}`).set('Authorization', auth(buyer)).expect(404);
    await http.post(`${API}/orders/${res.body.id}/pay`).set('Authorization', auth(buyer)).expect(404);
    await http.post(`${API}/payments/simulated/confirm`).set('Authorization', auth(buyer)).send({ orderId: res.body.id, outcome: 'approved' }).expect(404);
    await http.delete(`${API}/orders/${res.body.id}`).set('Authorization', auth(buyer)).expect(404);
    const mine = await http.get(`${API}/me/orders`).set('Authorization', auth(buyer)).expect(200);
    expect(mine.body.every((o: { id: string }) => o.id !== res.body.id)).toBe(true);
    // Cancelar libera; una nueva reserva para el mismo evento reemplaza la anterior.
    const before = await sold(general);
    await http.delete(`${API}/orders/${res.body.id}`).set('Authorization', auth(other)).expect(204);
    await http.delete(`${API}/orders/${res.body.id}`).set('Authorization', auth(other)).expect(204);
    expect(await sold(general)).toBe(before - 1);
    const a = await order(other, [{ ticketTypeId: general, quantity: 3 }]).expect(201);
    await order(other, [{ ticketTypeId: general, quantity: 1 }]).expect(201);
    expect(await sold(general)).toBe(before);
    const [prev] = await t.db.select().from(orders).where(eq(orders.id, a.body.id));
    expect(prev.status).toBe('cancelled');
  });

  it('sin sobreventa: 12 personas a la vez por las 4 entradas que quedan', async () => {
    const left = 5 - (await sold(vip));
    const people = await Promise.all(Array.from({ length: 12 }, (_, i) => createUser(t.db, { email: `p${i}@ejemplo.com`, role: 'fraterno' })));
    const results = await Promise.all(people.map((p) => order(p, [{ ticketTypeId: vip, quantity: 1 }])));
    expect(results.filter((r) => r.status === 201)).toHaveLength(left);
    expect(results.filter((r) => r.status === 409).every((r) => r.body.code === 'sold_out')).toBe(true);
    expect(await sold(vip)).toBe(5);
  });

  it('tope por persona y por compra', async () => {
    await order(buyer, [{ ticketTypeId: general, quantity: 11 }]).expect(400);
    // Ya tiene 3 pagadas: 3 + 8 > 10.
    const res = await order(buyer, [{ ticketTypeId: general, quantity: 8 }]).expect(409);
    expect(res.body.code).toBe('limit_per_person');
    await order(buyer, [{ ticketTypeId: general, quantity: 7 }]).expect(201);
  });

  it('una reserva vencida devuelve las entradas y ya no se puede pagar', async () => {
    const p = await createUser(t.db, { email: 'tarde@ejemplo.com', role: 'fraterno' });
    const res = await order(p, [{ ticketTypeId: general, quantity: 4 }]).expect(201);
    await http.post(`${API}/orders/${res.body.id}/pay`).set('Authorization', auth(p)).expect(200);
    const before = await sold(general);
    await t.db.update(orders).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(orders.id, res.body.id));
    const late = await http.post(`${API}/payments/simulated/confirm`).set('Authorization', auth(p)).send({ orderId: res.body.id, outcome: 'approved' }).expect(409);
    expect(late.body.code).toBe('order_expired');
    expect(await shop.expireStale()).toBeGreaterThanOrEqual(1);
    expect(await sold(general)).toBe(before - 4);
    const [o] = await t.db.select().from(orders).where(eq(orders.id, res.body.id));
    expect(o.status).toBe('expired');
    // Un aviso tardío del proveedor no reactiva la orden ni emite entradas.
    await expect(shop.confirmPaid(o.id, 'simulated', o.paymentRef!, o.totalCents)).rejects.toMatchObject({ code: 'payment_unmatched' });
    expect(await t.db.select().from(tickets).where(eq(tickets.orderId, o.id))).toHaveLength(0);
  });

  it('un monto distinto del de la orden no se acepta como pago', async () => {
    const p = await createUser(t.db, { email: 'monto@ejemplo.com', role: 'fraterno' });
    const res = await order(p, [{ ticketTypeId: general, quantity: 1 }]).expect(201);
    await http.post(`${API}/orders/${res.body.id}/pay`).set('Authorization', auth(p)).expect(200);
    const [o] = await t.db.select().from(orders).where(eq(orders.id, res.body.id));
    await expect(shop.confirmPaid(o.id, 'simulated', o.paymentRef!, 1)).rejects.toMatchObject({ code: 'payment_unmatched' });
    await expect(shop.confirmPaid(o.id, 'simulated', 'sim_otra-referencia', o.totalCents)).rejects.toMatchObject({ code: 'payment_unmatched' });
  });
});

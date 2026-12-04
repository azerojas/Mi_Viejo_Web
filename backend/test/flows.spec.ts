import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { enrollments, events, users } from '../src/db/schema';
import { EventsService } from '../src/modules/events/events.service';
import { TokenService } from '../src/modules/auth/token.service';
import { createTestApp, createUser, type TestApp } from './setup';

const JOIN = { name: 'María Quispe', email: 'maria@ejemplo.com', phone: '70000000', filial: 'Cochabamba', experiencia: 'Ninguna', fila: 'Chinas', consentimiento: true };

describe('Flujos de negocio', () => {
  let t: TestApp;
  let http: ReturnType<typeof request>;
  let tokens: TokenService;
  let admin: { id: string };
  const bearer = (u: { id: string; role: 'member' | 'guide' | 'admin' }) => `Bearer ${tokens.signAccess(u)}`;
  const adminAuth = () => bearer({ id: admin.id, role: 'admin' });

  beforeAll(async () => {
    t = await createTestApp();
    http = request(t.app.getHttpServer());
    tokens = t.app.get(TokenService);
    admin = await createUser(t.db, { email: 'admin@ejemplo.com', password: 'clave-admin-12345', role: 'admin' });
  });
  afterAll(() => t.close());

  it('Únete → aprobación → invitación → contraseña → ingreso', async () => {
    await http.post('/api/v1/join-requests').send(JOIN).expect(202);
    await http.post('/api/v1/join-requests').send(JOIN).expect(202); // duplicado: misma respuesta, no se guarda dos veces
    const list = await http.get('/api/v1/admin/join-requests').set('Authorization', adminAuth()).expect(200);
    expect(list.body.total).toBe(1);
    const reqId = list.body.items[0].id;

    const approved = await http.post(`/api/v1/admin/join-requests/${reqId}/approve`).set('Authorization', adminAuth()).send({}).expect(201);
    expect(approved.body.status).toBe('invited');
    await http.post(`/api/v1/admin/join-requests/${reqId}/approve`).set('Authorization', adminAuth()).send({}).expect(409);

    await t.queue.drain();
    const invite = t.mailer.outbox.find((m) => m.template === 'invite' && m.to === 'maria@ejemplo.com');
    expect(invite).toBeTruthy();
    const token = new URL((invite!.data as { link: string }).link).searchParams.get('token')!;

    // Una cuenta invitada todavía no puede ingresar.
    await http.post('/api/v1/auth/login').send({ email: 'maria@ejemplo.com', password: 'mi-clave-nueva-1' }).expect(401);
    await http.post('/api/v1/auth/accept-invite').send({ token, password: 'corta' }).expect(400);
    const accepted = await http.post('/api/v1/auth/accept-invite').send({ token, password: 'mi-clave-nueva-1' }).expect(200);
    expect(accepted.body.user.status).toBe('active');
    expect(accepted.body.user.row).toBe('Chinas');
    // El enlace es de un solo uso.
    await http.post('/api/v1/auth/accept-invite').send({ token, password: 'otra-clave-nueva-2' }).expect(400);
    await http.post('/api/v1/auth/login').send({ email: 'maria@ejemplo.com', password: 'mi-clave-nueva-1' }).expect(200);
  });

  it('una invitación no reactiva una cuenta que un administrador desactivó', async () => {
    await http.post('/api/v1/join-requests').send({ ...JOIN, email: 'desactivada@ejemplo.com' }).expect(202);
    const list = await http.get('/api/v1/admin/join-requests').set('Authorization', adminAuth()).expect(200);
    const id = list.body.items.find((i: { email: string }) => i.email === 'desactivada@ejemplo.com').id;
    const approved = await http.post(`/api/v1/admin/join-requests/${id}/approve`).set('Authorization', adminAuth()).send({}).expect(201);
    await http.patch(`/api/v1/admin/users/${approved.body.userId}`).set('Authorization', adminAuth()).send({ status: 'disabled' }).expect(200);
    await t.queue.drain();
    const mail = t.mailer.outbox.find((m) => m.template === 'invite' && m.to === 'desactivada@ejemplo.com')!;
    const token = new URL((mail.data as { link: string }).link).searchParams.get('token')!;
    await http.post('/api/v1/auth/accept-invite').send({ token, password: 'una-clave-larga-1' }).expect(400);
  });

  it('el campo trampa descarta bots sin delatarlo y se exige consentimiento', async () => {
    await http.post('/api/v1/join-requests').send({ ...JOIN, email: 'bot@ejemplo.com', website: 'http://spam' }).expect(202);
    await http.post('/api/v1/join-requests').send({ ...JOIN, email: 'sin@ejemplo.com', consentimiento: false }).expect(400);
    const list = await http.get('/api/v1/admin/join-requests').set('Authorization', adminAuth()).query({ status: 'pending' }).expect(200);
    expect(list.body.items.map((i: { email: string }) => i.email)).not.toContain('bot@ejemplo.com');
  });

  it('roles: un miembro no entra a rutas de administración', async () => {
    const member = await createUser(t.db, { email: 'miembro@ejemplo.com', password: 'clave-segura-123' });
    await http.get('/api/v1/admin/users').set('Authorization', bearer({ id: member.id, role: 'member' })).expect(403);
    await http.post('/api/v1/admin/events').set('Authorization', bearer({ id: member.id, role: 'member' })).send({}).expect(403);
  });

  it('eventos: creación validada, lectura pública y sin campos peligrosos', async () => {
    await http.post('/api/v1/admin/events').set('Authorization', adminAuth()).send({ slug: 'Mal Slug', title: 'x', description: '', place: 'x' }).expect(400);
    await http.post('/api/v1/admin/events').set('Authorization', adminAuth()).send({ slug: 'xss', title: 'Evento', description: 'd', place: 'Lugar', image: 'javascript:alert(1)' }).expect(400);
    await http.post('/api/v1/admin/events').set('Authorization', adminAuth()).send({ slug: 'extra', title: 'Evento', description: 'd', place: 'Lugar', seatsTaken: 0 }).expect(400);
    const created = await http.post('/api/v1/admin/events').set('Authorization', adminAuth()).send({ slug: 'ensayo-general', title: 'Ensayo general', description: 'Ensayo abierto.', date: '2099-01-10', place: 'Cochabamba', capacity: 3 }).expect(201);
    expect(created.body.seatsTaken).toBe(0);
    const pub = await http.get('/api/v1/events').expect(200);
    expect(pub.body.items.find((e: { slug: string }) => e.slug === 'ensayo-general').seatsLeft).toBe(3);
    await http.post('/api/v1/admin/events').set('Authorization', adminAuth()).send({ slug: 'ensayo-general', title: 'Otro', description: 'd', place: 'Lugar' }).expect(409);
  });

  it('inscripción: 10 personas a la vez por 3 cupos → exactamente 3 inscritas, sin sobreventa', async () => {
    const people = await Promise.all(Array.from({ length: 10 }, (_, i) => createUser(t.db, { email: `p${i}@ejemplo.com` })));
    const results = await Promise.all(people.map((p) => http.post('/api/v1/events/ensayo-general/enrollments').set('Authorization', bearer({ id: p.id, role: 'member' }))));
    const codes = results.map((r) => r.status).sort();
    expect(codes.filter((c) => c === 201)).toHaveLength(3);
    expect(codes.filter((c) => c === 409)).toHaveLength(7);
    expect(results.find((r) => r.status === 409)!.body.code).toBe('event_full');
    const [e] = await t.db.select().from(events).where(eq(events.slug, 'ensayo-general'));
    expect(e.seatsTaken).toBe(3);

    // Idempotente: repetir no consume otro cupo.
    const winner = people[results.findIndex((r) => r.status === 201)];
    const again = await http.post('/api/v1/events/ensayo-general/enrollments').set('Authorization', bearer({ id: winner.id, role: 'member' })).expect(200);
    expect(again.body.created).toBe(false);

    // Cada inscripción trae su QR: un código secreto, único, que también aparece en «mis inscripciones».
    const first = results.find((r) => r.status === 201)!.body.code as string;
    expect(first).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(again.body.code).toBe(first);
    expect(new Set(results.filter((r) => r.status === 201).map((r) => r.body.code)).size).toBe(3);
    const mine = await http.get('/api/v1/me/enrollments').set('Authorization', bearer({ id: winner.id, role: 'member' })).expect(200);
    expect(mine.body[0].code).toBe(first);

    // Cancelar devuelve el cupo; cancelar de nuevo no resta dos veces.
    await http.delete('/api/v1/events/ensayo-general/enrollments/me').set('Authorization', bearer({ id: winner.id, role: 'member' })).expect(204);
    await http.delete('/api/v1/events/ensayo-general/enrollments/me').set('Authorization', bearer({ id: winner.id, role: 'member' })).expect(204);
    const [after] = await t.db.select().from(events).where(eq(events.slug, 'ensayo-general'));
    expect(after.seatsTaken).toBe(2);
    expect((await http.get('/api/v1/me/enrollments').set('Authorization', bearer({ id: winner.id, role: 'member' })).expect(200)).body).toEqual([]);

    // El cupo no puede bajar por debajo de lo ya confirmado (restricción de la BD).
    await http.patch(`/api/v1/admin/events/${after.id}`).set('Authorization', adminAuth()).send({ capacity: 1 }).expect(409);
    // Con inscripciones, no se borra.
    await http.delete(`/api/v1/admin/events/${after.id}`).set('Authorization', adminAuth()).expect(409);
    const list = await http.get(`/api/v1/admin/events/${after.id}/enrollments`).set('Authorization', adminAuth()).expect(200);
    expect(list.body.total).toBe(2);
  });

  it('inscribirse de nuevo tras cancelar da un QR nuevo (el anterior deja de valer)', async () => {
    const p = await createUser(t.db, { email: 'vuelve@ejemplo.com' });
    await http.post('/api/v1/admin/events').set('Authorization', adminAuth()).send({ slug: 'peña', title: 'Peña', description: 'd', place: 'Lugar', date: '2099-02-01' }).expect(400);
    await http.post('/api/v1/admin/events').set('Authorization', adminAuth()).send({ slug: 'pena-folklorica', title: 'Peña', description: 'd', place: 'Lugar', date: '2099-02-01' }).expect(201);
    const auth = bearer({ id: p.id, role: 'member' });
    const one = await http.post('/api/v1/events/pena-folklorica/enrollments').set('Authorization', auth).expect(201);
    await http.delete('/api/v1/events/pena-folklorica/enrollments/me').set('Authorization', auth).expect(204);
    const two = await http.post('/api/v1/events/pena-folklorica/enrollments').set('Authorization', auth).expect(201);
    expect(two.body.code).not.toBe(one.body.code);
    await t.queue.drain();
    const mail = t.mailer.outbox.filter((m) => m.template === 'enrollment' && m.to === 'vuelve@ejemplo.com').at(-1);
    expect((mail!.data as { link: string }).link).toMatch(/\/mis-compras\/$/);
  });

  it('inscripción con costo: monto y moneda del evento, cupo retenido, QR solo tras pagar', async () => {
    await http.post('/api/v1/admin/events').set('Authorization', adminAuth()).send({ slug: 'cuota-mala', title: 'X', description: 'd', place: 'Lugar', feeCents: 0 }).expect(400);
    await http.post('/api/v1/admin/events').set('Authorization', adminAuth()).send({ slug: 'cuota-mala', title: 'X', description: 'd', place: 'Lugar', feeCents: 3000, currency: 'EUR' }).expect(400);
    await http.post('/api/v1/admin/events').set('Authorization', adminAuth()).send({ slug: 'recorrido-pago', title: 'Recorrido', description: 'd', place: 'Lugar', date: '2099-03-01', capacity: 1, feeCents: 1500, currency: 'USD' }).expect(201);
    const pub = await http.get('/api/v1/events/recorrido-pago').expect(200);
    expect(pub.body).toMatchObject({ feeCents: 1500, currency: 'USD' });

    const p = await createUser(t.db, { email: 'paga@ejemplo.com' });
    const auth = bearer({ id: p.id, role: 'member' });
    const r = await http.post('/api/v1/events/recorrido-pago/enrollments').set('Authorization', auth).expect(201);
    expect(r.body).toMatchObject({ status: 'pending', code: null, amountCents: 1500, currency: 'USD' });
    // Repetir no crea otra ni toma otro cupo; el cupo queda retenido para los demás.
    const again = await http.post('/api/v1/events/recorrido-pago/enrollments').set('Authorization', auth).expect(200);
    expect(again.body.id).toBe(r.body.id);
    const other = await createUser(t.db, { email: 'sin-cupo@ejemplo.com' });
    expect((await http.post('/api/v1/events/recorrido-pago/enrollments').set('Authorization', bearer({ id: other.id, role: 'member' })).expect(409)).body.code).toBe('event_full');

    // Otra persona no ve ni paga la inscripción ajena.
    await http.get(`/api/v1/me/enrollments/${r.body.id}`).set('Authorization', bearer({ id: other.id, role: 'member' })).expect(404);
    await http.post(`/api/v1/me/enrollments/${r.body.id}/simulated-confirm`).set('Authorization', auth).send({ outcome: 'approved' }).expect(409);
    await http.post(`/api/v1/me/enrollments/${r.body.id}/pay`).set('Authorization', auth).expect(200);
    await http.post(`/api/v1/me/enrollments/${r.body.id}/simulated-confirm`).set('Authorization', auth).send({ outcome: 'rejected' }).expect(402);
    const paid = await http.post(`/api/v1/me/enrollments/${r.body.id}/simulated-confirm`).set('Authorization', auth).send({ outcome: 'approved' }).expect(200);
    expect(paid.body).toMatchObject({ status: 'confirmed', amountCents: 1500, currency: 'USD' });
    expect(paid.body.code).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(paid.body.paidAt).toBeTruthy();
    await t.queue.drain();
    const mail = t.mailer.outbox.filter((m) => m.template === 'enrollment' && m.to === 'paga@ejemplo.com');
    expect(mail).toHaveLength(1);
    expect((mail[0].data as { paid: string }).paid).toBe('US$ 15.00');
    // Pagada no se cancela desde el sitio (habría que devolver el dinero).
    expect((await http.delete('/api/v1/events/recorrido-pago/enrollments/me').set('Authorization', auth).expect(409)).body.code).toBe('enrollment_paid');
  });

  it('inscripción con costo sin pagar: vence, libera el cupo y se puede volver a pedir', async () => {
    await http.post('/api/v1/admin/events').set('Authorization', adminAuth()).send({ slug: 'cuota-vence', title: 'Vence', description: 'd', place: 'Lugar', date: '2099-03-02', capacity: 1, feeCents: 3000 }).expect(201);
    const p = await createUser(t.db, { email: 'tarde@ejemplo.com' });
    const auth = bearer({ id: p.id, role: 'member' });
    const r = await http.post('/api/v1/events/cuota-vence/enrollments').set('Authorization', auth).expect(201);
    expect(r.body).toMatchObject({ amountCents: 3000, currency: 'BOB' });
    await http.post(`/api/v1/me/enrollments/${r.body.id}/pay`).set('Authorization', auth).expect(200);
    await t.db.update(enrollments).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(enrollments.id, r.body.id));
    expect((await http.post(`/api/v1/me/enrollments/${r.body.id}/simulated-confirm`).set('Authorization', auth).send({ outcome: 'approved' }).expect(409)).body.code).toBe('enrollment_expired');
    expect((await http.get('/api/v1/me/enrollments').set('Authorization', auth).expect(200)).body).toEqual([]);
    expect(await t.app.get(EventsService).expireStale()).toBe(1);
    const [e] = await t.db.select().from(events).where(eq(events.slug, 'cuota-vence'));
    expect(e.seatsTaken).toBe(0);
    const back = await http.post('/api/v1/events/cuota-vence/enrollments').set('Authorization', auth).expect(201);
    expect(back.body).toMatchObject({ status: 'pending', id: r.body.id });
    // Cancelar la que espera pago devuelve el cupo.
    await http.delete('/api/v1/events/cuota-vence/enrollments/me').set('Authorization', auth).expect(204);
    const [after] = await t.db.select().from(events).where(eq(events.slug, 'cuota-vence'));
    expect(after.seatsTaken).toBe(0);
  });

  it('mi cuenta: cambio mi nombre y celular, pero no mi correo ni mi rol', async () => {
    const p = await createUser(t.db, { email: 'perfil@ejemplo.com', fullName: 'Nombre Viejo' });
    const auth = bearer({ id: p.id, role: 'member' });
    const r = await http.patch('/api/v1/auth/me').set('Authorization', auth).send({ fullName: 'Ana Mamani', phone: '+591 71234567' }).expect(200);
    expect(r.body).toMatchObject({ fullName: 'Ana Mamani', phone: '+591 71234567', email: 'perfil@ejemplo.com', role: 'member' });
    await http.patch('/api/v1/auth/me').set('Authorization', auth).send({ role: 'admin' }).expect(400);
    await http.patch('/api/v1/auth/me').set('Authorization', auth).send({ email: 'otro@ejemplo.com' }).expect(400);
    await http.patch('/api/v1/auth/me').set('Authorization', auth).send({ phone: 'llámame' }).expect(400);
    await http.patch('/api/v1/auth/me').set('Authorization', auth).send({}).expect(400);
    await http.patch('/api/v1/auth/me').send({ fullName: 'Sin sesión' }).expect(401);
    const [row] = await t.db.select().from(users).where(eq(users.id, p.id));
    expect(row).toMatchObject({ fullName: 'Ana Mamani', email: 'perfil@ejemplo.com', role: 'member' });
  });

  it('no se inscribe en eventos cerrados o inexistentes', async () => {
    const p = await createUser(t.db, { email: 'cerrado@ejemplo.com' });
    await http.post('/api/v1/admin/events').set('Authorization', adminAuth()).send({ slug: 'cerrado', title: 'Cerrado', description: 'd', place: 'Lugar', enrollmentOpen: false }).expect(201);
    const r = await http.post('/api/v1/events/cerrado/enrollments').set('Authorization', bearer({ id: p.id, role: 'member' })).expect(409);
    expect(r.body.code).toBe('enrollment_closed');
    await http.post('/api/v1/events/no-existe/enrollments').set('Authorization', bearer({ id: p.id, role: 'member' })).expect(404);
    await http.post('/api/v1/events/..%2F..%2Fetc/enrollments').set('Authorization', bearer({ id: p.id, role: 'member' })).expect(400);
  });

  it('recuperación de contraseña: misma respuesta exista o no la cuenta, enlace de un uso, cierra sesiones', async () => {
    const a = await http.post('/api/v1/auth/forgot-password').send({ email: 'admin@ejemplo.com' }).expect(202);
    const b = await http.post('/api/v1/auth/forgot-password').send({ email: 'fantasma@ejemplo.com' }).expect(202);
    expect(a.body).toEqual(b.body);
    await t.queue.drain();
    const mail = t.mailer.outbox.find((m) => m.template === 'reset' && m.to === 'admin@ejemplo.com')!;
    const token = new URL((mail.data as { link: string }).link).searchParams.get('token')!;
    // Un segundo pedido inmediato no envía otro correo (enfriamiento por cuenta).
    await http.post('/api/v1/auth/forgot-password').send({ email: 'admin@ejemplo.com' }).expect(202);
    await t.queue.drain();
    expect(t.mailer.outbox.filter((m) => m.template === 'reset' && m.to === 'admin@ejemplo.com')).toHaveLength(1);
    await http.post('/api/v1/auth/reset-password').send({ token, password: 'clave-admin-nueva-1' }).expect(204);
    await http.post('/api/v1/auth/reset-password').send({ token, password: 'clave-admin-nueva-2' }).expect(400);
    await http.post('/api/v1/auth/login').send({ email: 'admin@ejemplo.com', password: 'clave-admin-nueva-1' }).expect(200);
  });

  it('administración de usuarios: no puede bloquearse a sí mismo; desactivar corta las sesiones', async () => {
    await http.patch(`/api/v1/admin/users/${admin.id}`).set('Authorization', adminAuth()).send({ role: 'member' }).expect(400);
    const u = await createUser(t.db, { email: 'saliente@ejemplo.com', password: 'clave-segura-123' });
    const login = await http.post('/api/v1/auth/login').send({ email: 'saliente@ejemplo.com', password: 'clave-segura-123' }).expect(200);
    const cookie = ([] as string[]).concat(login.headers['set-cookie']).find((c) => c.startsWith('mv_rt='))!.split(';')[0];
    await http.patch(`/api/v1/admin/users/${u.id}`).set('Authorization', adminAuth()).send({ status: 'disabled' }).expect(200);
    await http.post('/api/v1/auth/refresh').set('Cookie', cookie).set('X-Requested-With', 'mi-viejo').expect(401);
    const [row] = await t.db.select().from(users).where(eq(users.id, u.id));
    expect(row.status).toBe('disabled');
    const search = await http.get('/api/v1/admin/users').query({ q: '%' }).set('Authorization', adminAuth()).expect(200);
    expect(search.body.total).toBe(0); // «%» se busca literal, no como comodín
  });

  it('noticias: solo publicadas y ya vigentes', async () => {
    const auth = adminAuth();
    await http.post('/api/v1/admin/news').set('Authorization', auth).send({ slug: 'visible', title: 'Visible', summary: 'Resumen', body: 'Cuerpo', category: 'Comunidad' }).expect(201);
    await http.post('/api/v1/admin/news').set('Authorization', auth).send({ slug: 'futura', title: 'Futura', summary: 'Resumen', body: 'Cuerpo', category: 'Comunidad', publishedAt: '2099-01-01T00:00:00Z' }).expect(201);
    await http.post('/api/v1/admin/news').set('Authorization', auth).send({ slug: 'borrador', title: 'Borrador', summary: 'Resumen', body: 'Cuerpo', category: 'Comunidad', published: false }).expect(201);
    const r = await http.get('/api/v1/news').expect(200);
    expect(r.body.items.map((n: { slug: string }) => n.slug)).toEqual(['visible']);
    await http.get('/api/v1/news/futura').expect(404);
  });
});

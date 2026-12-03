import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { events, users } from '../src/db/schema';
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

    // Cancelar devuelve el cupo; cancelar de nuevo no resta dos veces.
    await http.delete('/api/v1/events/ensayo-general/enrollments/me').set('Authorization', bearer({ id: winner.id, role: 'member' })).expect(204);
    await http.delete('/api/v1/events/ensayo-general/enrollments/me').set('Authorization', bearer({ id: winner.id, role: 'member' })).expect(204);
    const [after] = await t.db.select().from(events).where(eq(events.slug, 'ensayo-general'));
    expect(after.seatsTaken).toBe(2);

    // El cupo no puede bajar por debajo de lo ya confirmado (restricción de la BD).
    await http.patch(`/api/v1/admin/events/${after.id}`).set('Authorization', adminAuth()).send({ capacity: 1 }).expect(409);
    // Con inscripciones, no se borra.
    await http.delete(`/api/v1/admin/events/${after.id}`).set('Authorization', adminAuth()).expect(409);
    const list = await http.get(`/api/v1/admin/events/${after.id}/enrollments`).set('Authorization', adminAuth()).expect(200);
    expect(list.body.total).toBe(2);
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

import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, createUser, TEST_ENV, type TestApp } from './setup';

const ORIGIN = 'http://localhost:4200';
const cookieOf = (res: request.Response) => ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('mv_rt='));

describe('Base HTTP y autenticación', () => {
  let t: TestApp;
  let http: ReturnType<typeof request>;
  beforeAll(async () => {
    t = await createTestApp();
    http = request(t.app.getHttpServer());
    await createUser(t.db, { email: 'ana@ejemplo.com', password: 'clave-segura-123' });
    await createUser(t.db, { email: 'inactiva@ejemplo.com', password: 'clave-segura-123', status: 'disabled' });
  });
  afterAll(() => t.close());

  it('health y ready responden', async () => {
    await http.get('/api/v1/health').expect(200, { status: 'ok' });
    const r = await http.get('/api/v1/health/ready').expect(200);
    expect(r.body.checks.database).toBe('ok');
  });

  it('cabeceras de seguridad y sin huella del servidor', async () => {
    const r = await http.get('/api/v1/health');
    expect(r.headers['x-powered-by']).toBeUndefined();
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['content-security-policy']).toContain("default-src 'none'");
    expect(r.headers['x-request-id']).toBeTruthy();
  });

  it('CORS solo para orígenes permitidos', async () => {
    const ok = await http.options('/api/v1/auth/login').set('Origin', ORIGIN).set('Access-Control-Request-Method', 'POST');
    expect(ok.headers['access-control-allow-origin']).toBe(ORIGIN);
    const bad = await http.options('/api/v1/auth/login').set('Origin', 'https://malicioso.example').set('Access-Control-Request-Method', 'POST');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('rutas protegidas por omisión y 404 sin detalles internos', async () => {
    const r = await http.get('/api/v1/auth/me').expect(401);
    expect(r.body.code).toBe('unauthorized');
    const nf = await http.get('/api/v1/no-existe').expect(404);
    expect(JSON.stringify(nf.body)).not.toMatch(/stack|at .*\.ts/);
  });

  it('mismo error para correo inexistente, contraseña incorrecta o cuenta desactivada', async () => {
    const a = await http.post('/api/v1/auth/login').send({ email: 'nadie@ejemplo.com', password: 'lo-que-sea-123' }).expect(401);
    const b = await http.post('/api/v1/auth/login').send({ email: 'ana@ejemplo.com', password: 'incorrecta-123' }).expect(401);
    const c = await http.post('/api/v1/auth/login').send({ email: 'inactiva@ejemplo.com', password: 'clave-segura-123' }).expect(401);
    expect(a.body.code).toBe('invalid_credentials');
    expect(a.body.message).toBe(b.body.message);
    expect(c.body.message).toBe(b.body.message);
  });

  it('valida la entrada y no acepta cuerpos gigantes', async () => {
    const r = await http.post('/api/v1/auth/login').send({ email: 'no-es-correo', password: 'x' }).expect(400);
    expect(r.body.code).toBe('validation_error');
    expect(r.body.details[0].path).toBe('email');
    await http.post('/api/v1/auth/login').set('Content-Type', 'application/json').send(JSON.stringify({ email: 'a@b.co', password: 'x'.repeat(200_000) })).expect(413);
    const bad = await http.post('/api/v1/auth/login').set('Content-Type', 'application/json').send('{"email": ').expect(400);
    expect(JSON.stringify(bad.body)).not.toMatch(/Unexpected|JSON at position|SyntaxError/);
    // Parámetros anidados del query string no se interpretan como objetos (evita contaminación de prototipos).
    await http.get('/api/v1/events').query('page[__proto__][x]=1&__proto__[polluted]=1').expect(200);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('login → me → refresh con rotación → reutilización detectada → logout', async () => {
    const login = await http.post('/api/v1/auth/login').send({ email: 'ANA@ejemplo.com ', password: 'clave-segura-123' }).expect(200);
    expect(login.body.accessToken).toBeTruthy();
    expect(login.body.refreshToken).toBeUndefined();
    expect(login.body.user.passwordHash).toBeUndefined();
    const c1 = cookieOf(login)!;
    expect(c1).toMatch(/HttpOnly/i);
    expect(c1).toMatch(/Path=\/api\/v1\/auth/);
    expect(c1).toMatch(/SameSite=Strict/i);

    const me = await http.get('/api/v1/auth/me').set('Authorization', `Bearer ${login.body.accessToken}`).expect(200);
    expect(me.body.email).toBe('ana@ejemplo.com');

    // Sin la cabecera propia (CSRF), la cookie sola no sirve.
    await http.post('/api/v1/auth/refresh').set('Cookie', c1.split(';')[0]).expect(403);
    await http.post('/api/v1/auth/refresh').set('Cookie', c1.split(';')[0]).set('X-Requested-With', 'mi-viejo').set('Origin', 'https://malicioso.example').expect(403);

    const r1 = await http.post('/api/v1/auth/refresh').set('Cookie', c1.split(';')[0]).set('X-Requested-With', 'mi-viejo').set('Origin', ORIGIN).expect(200);
    const c2 = cookieOf(r1)!;
    expect(c2.split(';')[0]).not.toBe(c1.split(';')[0]);

    // Reutilizar el token viejo revoca toda la familia: también cae el nuevo.
    await http.post('/api/v1/auth/refresh').set('Cookie', c1.split(';')[0]).set('X-Requested-With', 'mi-viejo').expect(401);
    await http.post('/api/v1/auth/refresh').set('Cookie', c2.split(';')[0]).set('X-Requested-With', 'mi-viejo').expect(401);

    const again = await http.post('/api/v1/auth/login').send({ email: 'ana@ejemplo.com', password: 'clave-segura-123' }).expect(200);
    const c3 = cookieOf(again)!.split(';')[0];
    await http.post('/api/v1/auth/logout').set('Cookie', c3).set('X-Requested-With', 'mi-viejo').expect(204);
    await http.post('/api/v1/auth/refresh').set('Cookie', c3).set('X-Requested-With', 'mi-viejo').expect(401);
  });

  it('rechaza JWT alterados, sin firma o de otro emisor', async () => {
    const forged = jwt.sign({ role: 'admin' }, 'otra-clave-que-no-es-la-del-servidor-123456', { subject: 'x', issuer: 'mi-viejo-api', audience: 'mi-viejo-web' });
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from('{"sub":"x","role":"admin"}').toString('base64url')}.`;
    const otherIssuer = jwt.sign({ role: 'admin' }, TEST_ENV.JWT_SECRET, { subject: 'x', issuer: 'otro', audience: 'mi-viejo-web' });
    for (const token of [forged, none, otherIssuer]) await http.get('/api/v1/admin/users').set('Authorization', `Bearer ${token}`).expect(401);
  });
});

describe('Bloqueo por intentos fallidos y límite de peticiones', () => {
  let t: TestApp;
  let http: ReturnType<typeof request>;
  beforeAll(async () => {
    t = await createTestApp();
    http = request(t.app.getHttpServer());
    await createUser(t.db, { email: 'beto@ejemplo.com', password: 'clave-segura-123' });
  });
  afterAll(() => t.close());

  it('bloquea la cuenta tras 5 fallos, aun con la contraseña correcta', async () => {
    for (let i = 0; i < 5; i++) await http.post('/api/v1/auth/login').send({ email: 'beto@ejemplo.com', password: `mala-${i}-123` }).expect(401);
    const r = await http.post('/api/v1/auth/login').send({ email: 'beto@ejemplo.com', password: 'clave-segura-123' }).expect(429);
    expect(r.body.code).toBe('account_locked');
  });

  it('limita el login por IP (10 por minuto)', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) codes.push((await http.post('/api/v1/auth/login').send({ email: `x${i}@ejemplo.com`, password: 'lo-que-sea-123' })).status);
    expect(codes).toContain(429);
  });
});

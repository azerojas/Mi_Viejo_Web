# API de Caporales Mi Viejo

Backend de miembros, inscripciones a eventos, solicitudes para unirse, eventos y noticias.
NestJS 11 + PostgreSQL (Drizzle) + Redis (BullMQ). Plan en [PLAN.md](PLAN.md), seguridad en [SECURITY.md](SECURITY.md).

## Probarlo en 1 minuto (sin instalar PostgreSQL)

```bash
cd backend
npm install
cp .env.example .env
# En .env: DATABASE_URL=pglite://memoria, COOKIE_SECURE=false, y genera JWT_SECRET e IP_HASH_SECRET:
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
npm run build && npm start
```

La BD en memoria carga los eventos y noticias de `public/content/contenido.json` y crea dos cuentas de demostración, ambas con la clave `demo-mi-viejo-2026`:
- `admin@miviejo.test`
- `miembro@miviejo.test`

Todo se borra al cerrar.

Para conectar el sitio, pon en `src/app/core/config.ts` `API_URL = 'http://localhost:3000/api/v1'` y en `.env` `CORS_ORIGINS=http://localhost:4200`.

## Con PostgreSQL real

```bash
# DATABASE_URL=postgres://usuario:clave@localhost:5432/mi_viejo en .env
npm run build
npm run db:migrate
SEED_ADMIN_EMAIL=tu@correo.com SEED_ADMIN_PASSWORD='una-clave-larga' npm run db:seed
npm start                     # API
npm run start:worker          # correos (necesita REDIS_URL)
```

## Producción (Docker)

```bash
cp .env.example .env          # completa secretos, SMTP, POSTGRES_PASSWORD, REDIS_PASSWORD, CORS_ORIGINS, FRONTEND_URL
# Cambia el dominio en Caddyfile
docker compose up -d --build
```

Levanta:
- **Caddy**, con HTTPS automático;
- **2 copias de la API**;
- un **worker** de correos;
- **PgBouncer**, **PostgreSQL 17** y **Redis**.

Las migraciones corren solas antes de arrancar.

Para más tráfico, sube `replicas` del servicio `api`: la API no guarda estado, y los límites de peticiones y la caché se comparten por Redis.

## Pruebas

```bash
npm test         # 20 pruebas de integración sobre PostgreSQL real en memoria (PGlite)
npm run typecheck
k6 run -e BASE=https://staging.tu-dominio/api/v1 load/k6.js   # carga: 1000 usuarios virtuales
```

## Endpoints (`/api/v1`)

| Método y ruta | Acceso | Qué hace |
|---|---|---|
| `GET /health`, `GET /health/ready` | público | Vida y disponibilidad (BD, Redis). |
| `POST /auth/login` | público | Ingreso: devuelve `accessToken` y deja la cookie de renovación. |
| `POST /auth/refresh`, `POST /auth/logout` | cookie + `X-Requested-With: mi-viejo` | Renovar o cerrar la sesión. |
| `GET /auth/me` | miembro | Perfil. |
| `POST /auth/accept-invite` | público (token) | Crear la contraseña desde la invitación. |
| `POST /auth/forgot-password`, `POST /auth/reset-password` | público | Recuperar la contraseña. |
| `POST /auth/change-password` | miembro | Cambiar la contraseña (cierra las demás sesiones). |
| `GET /events`, `GET /events/:slug` | público | Eventos publicados (`?scope=upcoming\|all&page&limit`). |
| `POST /events/:slug/enrollments` | miembro | Inscribirse (201 nueva, 200 ya existía, 409 sin cupo o cerrado). |
| `DELETE /events/:slug/enrollments/me` | miembro | Cancelar la inscripción. |
| `GET /me/enrollments` | miembro | Mis inscripciones. |
| `POST /join-requests` | público | Formulario Únete. |
| `GET /news`, `GET /news/:slug` | público | Noticias publicadas. |
| `GET/POST/PATCH/DELETE /admin/events…` | admin | Gestión de eventos y lista de inscritos (`/admin/events/:id/enrollments`). |
| `GET /admin/join-requests`, `POST …/:id/approve`, `POST …/:id/reject` | admin | Revisar solicitudes (aprobar envía la invitación). |
| `GET /admin/users`, `PATCH /admin/users/:id` | admin | Roles y estado de las cuentas. |
| `GET/POST/PATCH/DELETE /admin/news…` | admin | Gestión de noticias. |

Errores: `{ code, message, details?, requestId }`, con códigos estables como `invalid_credentials`, `event_full`, `validation_error` o `too_many_requests`.

## Estructura

```
src/
  config/        configuración validada (Zod)
  common/        errores, validación, decoradores de rol, utilidades
  db/            esquema, migraciones SQL, migrate y seed
  infra/         adaptadores: Redis, caché, cola de correos, límites de peticiones
  modules/       auth · events · join-requests · users · news · audit · health
  main.ts        servidor HTTP      worker.ts  consumidor de correos
test/            pruebas de integración
load/k6.js       prueba de carga
```

# Backend Caporales Mi Viejo: plan de desarrollo

API para miembros, inscripciones a eventos, solicitudes para unirse, noticias y eventos.
Objetivo de carga: **más de 1000 usuarios conectados a la vez** con latencia p95 < 300 ms en lecturas.

## Decisiones

| Tema | Decisión | Motivo |
|---|---|---|
| Arquitectura | Monolito modular por capas (controlador → servicio → repositorio), API REST `/api/v1` | 1000 concurrentes no justifican microservicios; módulos con límites claros permiten separarlos después. |
| Framework | NestJS 11 + TypeScript estricto | Mismo lenguaje que el frontend Angular; DI, guards, pipes e interceptores incluidos. |
| BD | PostgreSQL 16+ con **Drizzle ORM** y migraciones SQL versionadas | SQL explícito para operaciones atómicas (cupos); el mismo esquema corre en PGlite para las pruebas. |
| Caché / límites / colas | Redis (opcional en desarrollo) con BullMQ | Sin Redis, adaptadores en memoria: el código de negocio no cambia (patrón puerto/adaptador). |
| Autenticación | JWT de acceso (15 min, en memoria del cliente) + token de renovación opaco en cookie `httpOnly; Secure; SameSite` con **rotación y detección de reutilización** | API sin estado (escala horizontal) y sesiones revocables. |
| Contraseñas | Argon2id | Recomendación OWASP vigente. |
| Validación | Zod en el borde (DTO) y en la configuración | Nada entra sin esquema; la app no arranca con variables inválidas. |
| Registros | pino (JSON) con redacción de datos sensibles | Trazabilidad sin filtrar contraseñas ni tokens. |
| Despliegue | Dockerfile multi-etapa + `docker-compose` (api, worker, postgres, redis) | Funciona igual en Railway, Render o un VPS. |

## Modelo de datos

- `users`: miembros, guías y administradores. Estado `invited | active | disabled`, intentos fallidos y bloqueo temporal.
- `auth_tokens`: tokens de un solo uso (invitación, recuperación). Solo se guarda su hash SHA-256.
- `refresh_tokens`: familia de rotación, hash, expiración, revocación y reemplazo.
- `events`: datos públicos del evento, `capacity` opcional, `seats_taken` con `CHECK (seats_taken <= capacity)`.
- `enrollments`: `UNIQUE (event_id, user_id)`; la clave única hace la inscripción idempotente.
- `join_requests`: formulario «Únete», con estado `pending | approved | rejected`.
- `news`: noticias publicables.
- `audit_logs`: quién hizo qué y cuándo (acciones administrativas y de seguridad).

## Flujo de cuentas

1. Una persona envía el formulario **Únete** → `join_requests` (público, con límite de envíos y campo trampa contra bots).
2. Un administrador la **aprueba** → se crea el usuario `invited` y se envía (cola) un correo con enlace de invitación de 72 h.
3. La persona **define su contraseña** con ese enlace → `active`.
4. **Ingresa** y se **inscribe** a eventos desde la pantalla «Ingresar» ya existente.

## Fases

Cada fase termina con: compilación sin errores, pruebas en verde y una **revisión de seguridad** registrada en `SECURITY.md`.

### Fase 0: Base del proyecto
Estructura, configuración validada, logs, `helmet`, CORS con lista blanca, límite de tamaño del cuerpo, manejo uniforme de errores (sin trazas al cliente), `/health` y `/health/ready`, apagado ordenado.

### Fase 1: Base de datos
Esquema Drizzle, migraciones, índices, restricciones, *seed* con los datos ficticios del sitio, pool de conexiones configurable.

### Fase 2: Autenticación y autorización
Login, renovación con rotación, cierre de sesión, `me`, invitación, recuperación de contraseña, roles (RBAC) con guards, bloqueo tras intentos fallidos, límite de peticiones en rutas sensibles, respuestas que no revelan si un correo existe.

### Fase 3: Eventos e inscripciones
Lectura pública con caché; CRUD de administrador; inscripción atómica sin sobreventa (un solo `UPDATE … WHERE seats_taken < capacity`), idempotente y transaccional; cancelación que devuelve el cupo.

### Fase 4: Solicitudes «Únete» y administración de miembros
Envío público, revisión, aprobación que crea la invitación, gestión de roles y estados, auditoría.

### Fase 5: Noticias
Lectura pública paginada con caché; CRUD de administrador.

### Fase 6: Notificaciones en segundo plano
Puerto de colas (BullMQ / memoria) y *worker* de correos (SMTP / consola en desarrollo). Reintentos con espera exponencial.

### Fase 7: Integración con el frontend Angular
Servicio de autenticación, interceptor, login real, inscripción a eventos, envío del formulario Únete a la API, pantalla para definir contraseña.

### Fase 8: Endurecimiento y operación
Auditoría final (OWASP API Top 10), `npm audit`, prueba de carga k6 (1000 usuarios virtuales), Docker, CI de GitHub Actions, guía de despliegue.

## Patrones

Capas + repositorio · DTO con validación · inyección de dependencias · puerto/adaptador (caché, colas, correo) · cadena de guards (autenticación → rol) · caché bajo demanda · productor/consumidor (colas) · actualización atómica condicionada (cupos) · idempotencia por restricción única · eventos de dominio (inscripción creada → correo) · límite de peticiones · registro de auditoría.

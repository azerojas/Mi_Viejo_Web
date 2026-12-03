# Auditoría de seguridad: API Caporales Mi Viejo

Revisión por fases contra **OWASP API Security Top 10 (2023)** y ASVS nivel 2.
Cada control indica dónde vive en el código y qué prueba lo verifica (`test/*.spec.ts`, 20 pruebas sobre PostgreSQL real en memoria).

## Resumen

| Riesgo OWASP API | Estado | Control |
|---|---|---|
| API1 Autorización a nivel de objeto (BOLA) | ✅ | Las rutas de miembro usan siempre el `id` del token, nunca uno enviado por el cliente (`/me/...`, `/events/:slug/enrollments/me`). |
| API2 Autenticación rota | ✅ | Argon2id, bloqueo tras 5 fallos, límites por IP, rotación de tokens con detección de reutilización, mensajes que no revelan cuentas. |
| API3 Autorización a nivel de propiedad | ✅ | DTO Zod `strictObject` en administración (rechaza campos como `seatsTaken`); respuestas con proyecciones explícitas (nunca `passwordHash`). |
| API4 Consumo de recursos sin límite | ✅ | Límite global 300/min por IP y límites específicos; cuerpos ≤ 100 kB; paginación ≤ 50; `statement_timeout`; tope de hashes Argon2 simultáneos. |
| API5 Autorización a nivel de función | ✅ | Guard global de sesión (seguro por omisión) + guard de roles; `@Roles('admin')` en todos los controladores `admin/*`. |
| API6 Acceso sin límite a flujos sensibles | ✅ | Inscripción atómica e idempotente; solicitudes con campo trampa, deduplicación y límite; enfriamiento de correos de recuperación por cuenta. |
| API7 SSRF | ✅ N/A | La API no hace peticiones a URLs del usuario. Las imágenes son nombres de archivo o URLs `https` que solo se guardan. |
| API8 Mala configuración | ✅ | Helmet (CSP `default-src 'none'`, HSTS, nosniff), CORS con lista blanca, sin `x-powered-by`, errores sin trazas, configuración validada que no arranca si es insegura en producción. |
| API9 Inventario | ✅ | Versión en la ruta (`/api/v1`), rutas documentadas en `README.md`. |
| API10 Consumo inseguro de APIs | ✅ | Solo SMTP saliente; los datos del usuario se escapan en las plantillas de correo. |

## Fase 0: base

- **Configuración** (`src/config/env.ts`): esquema Zod; en producción exige `COOKIE_SECURE=true`, Redis, SMTP, prohíbe `CORS_ORIGINS=*` y la BD en memoria. Los secretos deben tener ≥ 32 caracteres. Los errores de configuración muestran el nombre de la variable, nunca su valor.
- **Errores** (`src/common/http-exception.filter.ts`): formato único `{code, message, details?, requestId}`. Los 500 se registran completos y el cliente solo recibe un mensaje genérico. Prueba: *rutas protegidas por omisión y 404 sin detalles internos*.
- **Cabeceras** (`src/bootstrap.ts`): Helmet, `trust proxy` explícito (la IP se toma del proxy solo si se configura `TRUST_PROXY`), analizador de query simple (sin objetos anidados: evita contaminación de prototipos). Pruebas: *cabeceras de seguridad*, *CORS solo para orígenes permitidos*, *valida la entrada y no acepta cuerpos gigantes*.
- **Registros** (`src/app.module.ts`): JSON con `requestId`; se ocultan `authorization`, `cookie`, `set-cookie`, contraseñas y tokens.

## Fase 1: base de datos

- Restricciones en la BD, no solo en el código: `CHECK (seats_taken <= capacity)`, correo en minúsculas, claves únicas (correo, slug, inscripción evento+usuario, hash de token).
- Todas las consultas son parametrizadas (Drizzle). La búsqueda de usuarios escapa `%` y `_`. Prueba: *«%» se busca literal*.
- Pool con `statement_timeout`, `idle_in_transaction_session_timeout` y límite de conexiones; detrás de PgBouncer se fijan en el servidor (`docker-compose.yml`).
- Datos personales mínimos: la IP de las solicitudes se guarda como HMAC con pimienta, no en claro.

## Fase 2: autenticación

- **Contraseñas**: Argon2id (19 MiB, t=2), mínimo 10 caracteres y máximo 128 (NIST 800-63B). Semáforo de 8 hashes simultáneos por instancia para que un pico de ingresos no agote la memoria.
- **Sin enumeración de cuentas**: mismo mensaje y mismo trabajo de hash si el correo no existe, la contraseña falla o la cuenta no está activa; recuperación con respuesta idéntica. Pruebas: *mismo error para correo inexistente…*, *recuperación de contraseña…*.
- **Bloqueo**: 5 fallos → 15 min (contador atómico en SQL). Límites: login 10/min, recuperación 3/15 min y enlace 10/15 min por IP. Pruebas: *bloquea la cuenta tras 5 fallos*, *limita el login por IP*.
- **Tokens**:
  - Acceso: JWT HS256 de 15 min, con emisor, audiencia y algoritmo fijados (rechaza `alg:none`, firmas ajenas y otros emisores). Prueba: *rechaza JWT alterados*.
  - Renovación: token opaco de 256 bits, guardado como SHA-256, en cookie `httpOnly; SameSite=Strict; Path=/api/v1/auth`. Rotación en cada uso; si se reutiliza un token ya rotado, se revoca toda la familia (las dos sesiones caen). Prueba: *login → me → refresh con rotación → reutilización detectada → logout*.
  - Un solo uso (invitación 72 h, recuperación 1 h): se consumen con un `UPDATE … WHERE used_at IS NULL AND expires_at > now()` atómico. Una invitación solo activa cuentas aún invitadas. Pruebas: *el enlace es de un solo uso*, *una invitación no reactiva una cuenta desactivada*.
- **CSRF**: las rutas que usan la cookie (`refresh`, `logout`) exigen la cabecera `X-Requested-With: mi-viejo` (fuerza la verificación previa de CORS) y un `Origin` permitido. El token de acceso viaja en `Authorization`, que un sitio ajeno no puede añadir.
- **Cliente** (`src/app/core/session.service.ts`): el token de acceso vive solo en memoria (nunca en `localStorage`); los enlaces con token se borran de la barra de direcciones al leerse. Verificado en el navegador: *localStorage/sessionStorage sin tokens*.
- Cambiar o restablecer la contraseña, desactivar una cuenta o cambiarle el rol revoca todas sus sesiones.

## Fase 3: eventos e inscripciones

- **Sin sobreventa**: un único `UPDATE events SET seats_taken = seats_taken + 1 WHERE … seats_taken < capacity` dentro de la transacción; PostgreSQL serializa las escrituras sobre la fila. Prueba: *10 personas a la vez por 3 cupos → exactamente 3*.
- **Idempotencia**: clave única (evento, usuario) + `SELECT … FOR UPDATE`; repetir la inscripción devuelve 200 sin consumir cupo, y cancelar dos veces no resta dos cupos.
- No se borra un evento con inscripciones, ni se baja el cupo por debajo de lo confirmado (restricción de la BD → 409).
- Imágenes: solo nombre de archivo o URL `https` (rechaza `javascript:` y `data:`). Prueba: *creación validada…*.

## Fase 4: solicitudes y administración

- Formulario público: campo trampa (los bots reciben la misma respuesta y no se guarda), deduplicación por correo en 24 h, consentimiento obligatorio, 5 envíos por hora por IP.
- Aprobar es transaccional y condicionado a `status = 'pending'`: dos administradores a la vez no crean dos cuentas.
- Un administrador no puede quitarse el rol ni desactivarse a sí mismo.
- Toda acción administrativa y de seguridad queda en `audit_logs` (quién, qué, cuándo, IP).

## Fase 5 y 6: noticias y colas

- Las noticias programadas (`publishedAt` futuro) o en borrador no se exponen. Prueba: *noticias: solo publicadas y ya vigentes*.
- Los correos salen por la cola (BullMQ con 5 reintentos y espera exponencial); la petición del usuario nunca espera al servidor SMTP. Las plantillas escapan HTML.

## Fase 7: integración con el frontend

- La CSP del sitio (`src/index.html`) debe permitir el origen de la API en `connect-src`. Recomendado: servir la API bajo el mismo dominio (`/api`), así basta `'self'` y la cookie es del mismo sitio.
- El formulario Únete envía a la API solo si `API_URL` está configurada. Si no, usa Web3Forms como antes.

## Fase 8: dependencias y carga

- `npm audit --omit=dev`: **0 vulnerabilidades** en producción. Quedan 4 avisos moderados de `esbuild` dentro de `drizzle-kit` (herramienta de desarrollo que no se usa como servidor); no llegan a la imagen Docker (`npm prune --omit=dev`).
- La CI (`.github/workflows/ci.yml`) falla ante vulnerabilidades altas en producción.
- Carga medida (una instancia, BD en memoria, mismo equipo que el generador): **1000 conexiones simultáneas durante 15 s → 34 329 respuestas, 0 errores, ~2300 peticiones/s, p50 437 ms, p99 1,2 s**. Son 1000 conexiones pidiendo sin pausa; 1000 personas reales generan un 10 % de esa carga. Repetir con `load/k6.js` contra el entorno de pruebas con PostgreSQL real.

## Riesgos aceptados y pendientes

| Tema | Decisión |
|---|---|
| Un token de acceso sigue valiendo hasta 15 min tras desactivar la cuenta | Aceptado: es el precio de no consultar la BD en cada petición. La renovación ya falla al instante. |
| Bots desde muchas IPs en el formulario Únete | Recomendado antes de publicar: Cloudflare Turnstile en el formulario. |
| Rotación del `JWT_SECRET` | Cambiarlo cierra todas las sesiones de acceso (se renuevan solas con la cookie). Hacerlo si se sospecha una filtración. |
| Copias de seguridad de PostgreSQL | Configurarlas en el proveedor (diarias, con retención de 7 a 30 días) y probar una restauración. |
| `docker-compose.yml` | No se pudo ejecutar en este equipo (Docker apagado): validar en el servidor. |

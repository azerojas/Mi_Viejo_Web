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

## Fases 9 a 13: cuentas de fraterno y venta de entradas

Detalle del diseño en [PLAN-TIENDA.md](PLAN-TIENDA.md). Pruebas en `test/shop.spec.ts`.

- **Registro sin contraseña previa**: la contraseña se crea al abrir el enlace del correo, nunca al registrarse. Si se pidiera antes, alguien podría registrar el correo de otra persona con una clave propia y quedarse con la cuenta (y sus QR) cuando el dueño confirmara.
  - La respuesta es la misma exista o no el correo. Al dueño de una cuenta existente le llega un aviso, con enfriamiento de 10 minutos.
  - Hay un campo trampa contra bots, aceptación obligatoria de términos y un límite de 5 registros cada 15 min.
  - La ruta de regreso solo admite rutas internas (sin redirección abierta).
  - Prueba: *registro → correo → contraseña → sesión; misma respuesta si el correo ya existe*.
- **El precio lo pone el servidor**: el pedido solo trae tipo y cantidad. Los DTO `strictObject` rechazan `priceCents` y `totalCents`. El precio queda congelado en `order_items`.
- **Sin sobreventa**: un único `UPDATE … SET sold = sold + n WHERE sold + n <= capacity` por tipo y `CHECK (sold <= capacity)` en la BD. Prueba: *12 personas a la vez por las 4 entradas que quedan → exactamente 4*.
- **Tope por persona** (10 por evento): las compras de un mismo usuario se procesan de a una gracias a `SELECT … FOR UPDATE` sobre su fila, así que no se puede saltar el tope con peticiones en paralelo.
- **Idempotencia**: la cabecera `Idempotency-Key` garantiza que un doble clic o un reintento devuelvan la misma orden. Una nueva reserva para el mismo evento cancela la anterior y libera su cupo.
- **Retención de 10 min**: cada minuto se vencen las reservas sin pagar con `FOR UPDATE SKIP LOCKED`, que es seguro con varias réplicas. El cupo se devuelve una sola vez, al salir de `pending`.
- **Confirmación del pago**: es condicionada a `pending` y exige el mismo proveedor, la misma referencia y el mismo monto.
  - Repetirla no emite más entradas.
  - Un pago que llega tarde o con otro monto se rechaza y queda auditado (`order.payment_unmatched`) para revisarlo y devolverlo.
  - Pruebas: *una reserva vencida…*, *un monto distinto…*.
- **Pago simulado**: con un proveedor real, la ruta `/payments/simulated/confirm` responde 404. En producción la API no arranca con el simulado salvo `ALLOW_SIMULATED_PAYMENTS=true`, porque entrega entradas sin cobrar.
  - El proveedor real deberá confirmar por un webhook firmado, verificado en el servidor, que llame a `ShopService.confirmPaid`.
- **Sin acceso a lo ajeno (BOLA)**: las órdenes y entradas se buscan por `id` y usuario a la vez, y quien no es dueño recibe 404. Prueba: *cada quien ve y paga solo lo suyo*.
- **Código del QR**: son 128 bits aleatorios, únicos en la BD, imposibles de adivinar. El QR se dibuja en el navegador como SVG, sin `innerHTML` ni imágenes `data:`.
- **Límite por persona, no por IP**: con sesión, el límite de peticiones se cuenta por usuario (JWT verificado); sin sesión, por IP. En un evento cientos de personas comparten el mismo wifi.
- **Sin atajos**: un evento con entradas rechaza la inscripción gratuita (`tickets_required`), así que no se puede saltar la compra.

## Riesgos aceptados y pendientes

| Tema | Decisión |
|---|---|
| Un token de acceso sigue valiendo hasta 15 min tras desactivar la cuenta | Aceptado: es el precio de no consultar la BD en cada petición. La renovación ya falla al instante. |
| Bots desde muchas IPs en el formulario Únete | Recomendado antes de publicar: Cloudflare Turnstile en el formulario. |
| Rotación del `JWT_SECRET` | Cambiarlo cierra todas las sesiones de acceso (se renuevan solas con la cookie). Hacerlo si se sospecha una filtración. |
| Copias de seguridad de PostgreSQL | Configurarlas en el proveedor (diarias, con retención de 7 a 30 días) y probar una restauración. |
| Validar entradas en la puerta | Pendiente (panel de administración): marcar `used` con un `UPDATE … WHERE status = 'valid'` atómico, para que un QR copiado no entre dos veces. |
| Proveedor de pago real | Pendiente: adaptador + webhook con firma y verificación del monto; devoluciones de pagos tardíos (`order.payment_unmatched`). |
| `docker-compose.yml` | No se pudo ejecutar en este equipo (Docker apagado): validar en el servidor. |

## Tienda de ropa y accesorios

Separada de la venta de entradas (`modules/store`, tablas `products`, `product_variants`, `store_orders`, `store_order_items`). Pruebas en `test/store.spec.ts`. Aplica las mismas garantías que las entradas:

- Sin sobreventa: el stock de cada talla y color baja con un `UPDATE … WHERE stock >= n` y `CHECK (stock >= 0)`; vuelve si el pedido se cancela o vence (15 min).
- Precios y envío los calcula el servidor; el cliente solo envía variantes y cantidades (DTO estricto). El total queda atado por `CHECK (total = subtotal + envío)`.
- Con envío se exigen ciudad (de una lista cerrada) y dirección; con recojo no se guarda ninguna dirección.
- Un pedido abierto por persona, `Idempotency-Key`, pago idempotente y condicionado a proveedor, referencia y monto; cada quien ve solo sus pedidos (404 para el resto).

Pendiente: tarifas de envío y punto de recojo reales (hoy ficticios en `store.constants.ts`), fotos de los productos y el panel de administración (cargar productos y stock, marcar pedidos como listos o enviados).

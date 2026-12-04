# Cuentas de fraterno y venta de entradas: plan de desarrollo

Continúa [PLAN.md](PLAN.md). Funciona como una boletería en línea: **cualquiera ve los eventos, los tipos de entrada y los precios**, pero para comprar hay que **tener una cuenta de fraterno** (registrarse o ingresar).

Decisiones tomadas:
- La tienda vende **solo entradas**: varios tipos por evento (General, Preferencial…), cada uno con su precio y su cupo.
- El pago es **simulado** por ahora. El proveedor real (QR de un banco boliviano, Libélula u otro) se conecta después sin cambiar la tienda.
- El panel de administración queda para la siguiente sesión. Por ahora los tipos de entrada salen de datos ficticios de prueba.

## Quién es quién

| Rol | Cómo llega | Qué puede hacer |
|---|---|---|
| `fraterno` | Se registra solo y confirma su correo | Inscribirse a eventos, comprar entradas, ver sus entradas |
| `member` / `guide` | Solicitud «Únete» aprobada (invitación) | Lo mismo que un fraterno; más adelante, funciones de la comparsa |
| `admin` | Seed | Todo (panel: próxima sesión) |

## Modelo de datos (nuevo)

- `users.role` suma `fraterno`; `auth_tokens.type` suma `verify` (confirmación del correo).
- `ticket_types`: evento, nombre, precio en centavos (Bs), cupo, `sold` (vendidas + retenidas), máximo por compra, venta abierta. `CHECK (sold <= capacity)`.
- `orders`: código legible (`MV-7K2Q9X`), usuario, evento, estado `pending | paid | cancelled | expired`, total, retención hasta (`expires_at`, 10 min), proveedor y referencia de pago, clave de idempotencia.
- `order_items`: tipo de entrada, cantidad y **precio unitario congelado** al reservar.
- `tickets`: una fila por entrada emitida, con un código aleatorio de 128 bits (el contenido del QR) y estado `valid | used | void`.

## Flujo de compra

1. **Elegir**: `GET /events/:slug/tickets` (público) muestra los tipos, precios y si quedan entradas.
2. **Reservar**: `POST /orders` (con sesión). El servidor calcula el precio, que nunca viene del cliente. Retiene las entradas con un único `UPDATE … WHERE sold + n <= capacity` por tipo, así no hay sobreventa. La reserva dura 10 minutos; repetir la misma `Idempotency-Key` no crea otra orden.
3. **Pagar**: `POST /orders/:id/pay` abre el pago con el proveedor configurado. Con el simulado, la pantalla de prueba confirma con `POST /payments/simulated/confirm`.
4. **Confirmar**: la confirmación es idempotente y condicionada a `status = 'pending'`. Marca la orden pagada, emite las entradas y encola el correo.
5. **Vencer**: una tarea cada minuto (`FOR UPDATE SKIP LOCKED`, segura con varias réplicas) vence las reservas no pagadas y devuelve el cupo.

## Fases

Cada fase termina con compilación limpia, pruebas en verde y su revisión de seguridad en `SECURITY.md`.

### Fase 9: Registro de fraternos
`POST /auth/register` y `POST /auth/verify-email`. La respuesta es la misma exista o no el correo; si ya existe, al dueño le llega un aviso por correo. Límite por IP, enlace de confirmación de 24 h y reenvío con enfriamiento. Un ingreso sin confirmar el correo avisa y reenvía el enlace.

### Fase 10: Tipos de entrada y reservas
Esquema y migración, lectura pública con caché, reserva atómica, máximo por persona y evento, cancelación y vencimiento que devuelven el cupo.

### Fase 11: Pago
Puerto `PaymentProvider` con un adaptador simulado, que se rechaza en producción salvo que se active a propósito. Confirmación idempotente, emisión de entradas, correo y auditoría.

### Fase 12: Frontend
- Pantallas de registro y de confirmación del correo.
- «Entradas» en cada evento: tipos, cantidades y total.
- Si no hay sesión, se pide ingresar o registrarse y luego se vuelve a la compra.
- Pago con temporizador de la reserva.
- «Mis entradas» con su QR.

### Fase 13: Auditoría y pruebas
Pruebas de concurrencia (sin sobreventa al vender varias entradas a la vez), de acceso solo a los propios datos (BOLA), de precio manipulado y de pago repetido. Después, la prueba de punta a punta en el navegador.

## Fuera de esta etapa
- Panel de administración para crear tipos de entrada, ver ventas y validar entradas en la puerta.
- Proveedor de pago real y devoluciones.

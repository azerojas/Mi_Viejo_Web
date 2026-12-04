import { sql } from 'drizzle-orm';
import { boolean, check, date, index, inet, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';

export const roleEnum = pgEnum('user_role', ['member', 'guide', 'admin', 'fraterno']);
export const userStatusEnum = pgEnum('user_status', ['invited', 'active', 'disabled', 'unverified']);
export const tokenTypeEnum = pgEnum('auth_token_type', ['invite', 'reset', 'verify']);
/** `pending`: inscripción con costo que aún no se pagó (retiene el cupo hasta `expires_at`). */
export const enrollmentStatusEnum = pgEnum('enrollment_status', ['pending', 'confirmed', 'cancelled']);
export const orderStatusEnum = pgEnum('order_status', ['pending', 'paid', 'cancelled', 'expired']);
export const ticketStatusEnum = pgEnum('ticket_status', ['valid', 'used', 'void']);
export const productCategoryEnum = pgEnum('product_category', ['ropa', 'accesorios']);
export const fulfillmentEnum = pgEnum('fulfillment', ['pickup', 'delivery']);
export const joinStatusEnum = pgEnum('join_request_status', ['pending', 'approved', 'rejected']);

const stamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
};

/** Fraternos (registro propio), miembros, guías y administradores. El correo se guarda en minúsculas; el índice único lo hace la llave de ingreso. */
export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: varchar('email', { length: 254 }).notNull(),
    passwordHash: text('password_hash'),
    fullName: varchar('full_name', { length: 120 }).notNull(),
    phone: varchar('phone', { length: 30 }),
    branch: varchar('branch', { length: 60 }),
    row: varchar('row', { length: 40 }),
    role: roleEnum('role').notNull().default('member'),
    status: userStatusEnum('status').notNull().default('invited'),
    failedLogins: integer('failed_logins').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    /** Aceptación de términos y privacidad al registrarse (cuentas creadas por la propia persona). */
    termsAcceptedAt: timestamp('terms_accepted_at', { withTimezone: true }),
    ...stamps,
  },
  (t) => [uniqueIndex('users_email_uq').on(t.email), check('users_email_lower', sql`${t.email} = lower(${t.email})`)],
);

/** Tokens de un solo uso (invitación y recuperación). Solo se guarda el hash SHA-256: una fuga de la BD no los expone. */
export const authTokens = pgTable(
  'auth_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    type: tokenTypeEnum('type').notNull(),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: stamps.createdAt,
  },
  (t) => [uniqueIndex('auth_tokens_hash_uq').on(t.tokenHash), index('auth_tokens_user_idx').on(t.userId)],
);

/** Tokens de renovación con rotación: cada uso crea uno nuevo en la misma familia; reutilizar uno ya rotado revoca la familia. */
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    familyId: uuid('family_id').notNull(),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    replacedBy: uuid('replaced_by'),
    userAgent: varchar('user_agent', { length: 255 }),
    createdAt: stamps.createdAt,
  },
  (t) => [uniqueIndex('refresh_tokens_hash_uq').on(t.tokenHash), index('refresh_tokens_family_idx').on(t.familyId), index('refresh_tokens_user_idx').on(t.userId)],
);

/**
 * Eventos. `seatsTaken` nunca supera `capacity` (restricción en la BD, no solo en el código).
 * `feeCents`: costo de la inscripción en centavos de `currency` (null = gratuita). Los eventos con entradas usan `ticket_types`.
 */
export const events = pgTable(
  'events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: varchar('slug', { length: 80 }).notNull(),
    title: varchar('title', { length: 120 }).notNull(),
    description: text('description').notNull(),
    date: date('date'),
    time: varchar('time', { length: 5 }),
    place: varchar('place', { length: 160 }).notNull(),
    address: varchar('address', { length: 200 }),
    category: varchar('category', { length: 60 }),
    image: varchar('image', { length: 300 }),
    capacity: integer('capacity'),
    seatsTaken: integer('seats_taken').notNull().default(0),
    enrollmentOpen: boolean('enrollment_open').notNull().default(true),
    feeCents: integer('fee_cents'),
    currency: varchar('currency', { length: 3 }).notNull().default('BOB'),
    published: boolean('published').notNull().default(true),
    ...stamps,
  },
  (t) => [
    uniqueIndex('events_slug_uq').on(t.slug),
    check('events_fee', sql`${t.feeCents} IS NULL OR ${t.feeCents} > 0`),
    check('events_currency', sql`${t.currency} IN ('BOB', 'USD')`),
    index('events_public_idx').on(t.published, t.date),
    check('events_capacity_positive', sql`${t.capacity} IS NULL OR ${t.capacity} > 0`),
    check('events_seats_range', sql`${t.seatsTaken} >= 0 AND (${t.capacity} IS NULL OR ${t.seatsTaken} <= ${t.capacity})`),
  ],
);

/**
 * Inscripciones. La clave única (evento, usuario) hace que inscribirse dos veces sea imposible (idempotencia).
 * Si el evento tiene costo, nace `pending` con el monto y la moneda congelados y retiene el cupo hasta `expires_at`;
 * al confirmarse el pago pasa a `confirmed`. Gratuita: nace `confirmed` y sin monto.
 */
export const enrollments = pgTable(
  'enrollments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'restrict' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    status: enrollmentStatusEnum('status').notNull().default('confirmed'),
    /** Código secreto del QR de la inscripción (se muestra en la puerta). Cambia si la persona cancela y vuelve a inscribirse. */
    code: text('code').notNull(),
    amountCents: integer('amount_cents'),
    currency: varchar('currency', { length: 3 }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    paymentProvider: varchar('payment_provider', { length: 30 }),
    paymentRef: varchar('payment_ref', { length: 100 }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    ...stamps,
  },
  (t) => [
    uniqueIndex('enrollments_event_user_uq').on(t.eventId, t.userId),
    uniqueIndex('enrollments_code_uq').on(t.code),
    uniqueIndex('enrollments_payment_ref_uq').on(t.paymentProvider, t.paymentRef),
    index('enrollments_user_idx').on(t.userId),
    index('enrollments_pending_idx').on(t.status, t.expiresAt),
    check('enrollments_amount', sql`${t.amountCents} IS NULL OR (${t.amountCents} > 0 AND ${t.currency} IS NOT NULL)`),
  ],
);

/** Solicitudes del formulario «Únete». La IP se guarda como hash con pimienta (privacidad), solo para frenar abusos. */
export const joinRequests = pgTable(
  'join_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    fullName: varchar('full_name', { length: 120 }).notNull(),
    email: varchar('email', { length: 254 }).notNull(),
    phone: varchar('phone', { length: 30 }).notNull(),
    branch: varchar('branch', { length: 60 }).notNull(),
    experience: varchar('experience', { length: 40 }).notNull(),
    preferredRow: varchar('preferred_row', { length: 40 }),
    message: text('message'),
    consentAt: timestamp('consent_at', { withTimezone: true }).notNull(),
    status: joinStatusEnum('status').notNull().default('pending'),
    reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    ipHash: varchar('ip_hash', { length: 64 }),
    ...stamps,
  },
  (t) => [index('join_requests_status_idx').on(t.status, t.createdAt), index('join_requests_email_idx').on(t.email)],
);

export const news = pgTable(
  'news',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: varchar('slug', { length: 80 }).notNull(),
    title: varchar('title', { length: 160 }).notNull(),
    summary: varchar('summary', { length: 400 }).notNull(),
    body: text('body').notNull(),
    category: varchar('category', { length: 60 }).notNull(),
    image: varchar('image', { length: 300 }),
    caption: varchar('caption', { length: 300 }),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull().defaultNow(),
    published: boolean('published').notNull().default(true),
    ...stamps,
  },
  (t) => [uniqueIndex('news_slug_uq').on(t.slug), index('news_public_idx').on(t.published, t.publishedAt)],
);

/** Registro de auditoría: acciones administrativas y eventos de seguridad. Solo se inserta; nunca se edita. */
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: varchar('action', { length: 60 }).notNull(),
    entity: varchar('entity', { length: 40 }),
    entityId: uuid('entity_id'),
    meta: jsonb('meta'),
    ip: inet('ip'),
    createdAt: stamps.createdAt,
  },
  (t) => [index('audit_logs_created_idx').on(t.createdAt), index('audit_logs_actor_idx').on(t.actorId)],
);

/**
 * Tipos de entrada de un evento (General, Preferencial…). `sold` cuenta las vendidas y las retenidas en reservas
 * vigentes; nunca supera `capacity` (restricción en la BD). Precio en centavos de boliviano: sin errores de redondeo.
 */
export const ticketTypes = pgTable(
  'ticket_types',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 60 }).notNull(),
    description: varchar('description', { length: 200 }),
    priceCents: integer('price_cents').notNull(),
    capacity: integer('capacity').notNull(),
    sold: integer('sold').notNull().default(0),
    maxPerOrder: integer('max_per_order').notNull().default(10),
    salesOpen: boolean('sales_open').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    ...stamps,
  },
  (t) => [
    index('ticket_types_event_idx').on(t.eventId),
    uniqueIndex('ticket_types_event_name_uq').on(t.eventId, t.name),
    check('ticket_types_price', sql`${t.priceCents} >= 0`),
    check('ticket_types_capacity', sql`${t.capacity} > 0`),
    check('ticket_types_sold_range', sql`${t.sold} >= 0 AND ${t.sold} <= ${t.capacity}`),
    check('ticket_types_max', sql`${t.maxPerOrder} BETWEEN 1 AND 20`),
  ],
);

/**
 * Órdenes de compra. Una orden `pending` retiene entradas hasta `expires_at`; si no se paga, vence y las devuelve.
 * `(user_id, idempotency_key)` única: reintentar la misma compra no crea dos órdenes.
 */
export const orders = pgTable(
  'orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: varchar('code', { length: 12 }).notNull(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'restrict' }),
    status: orderStatusEnum('status').notNull().default('pending'),
    totalCents: integer('total_cents').notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('BOB'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 64 }),
    paymentProvider: varchar('payment_provider', { length: 30 }),
    paymentRef: varchar('payment_ref', { length: 100 }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    ...stamps,
  },
  (t) => [
    uniqueIndex('orders_code_uq').on(t.code),
    uniqueIndex('orders_idem_uq').on(t.userId, t.idempotencyKey),
    uniqueIndex('orders_payment_ref_uq').on(t.paymentProvider, t.paymentRef),
    index('orders_user_idx').on(t.userId, t.createdAt),
    index('orders_pending_idx').on(t.status, t.expiresAt),
    check('orders_total', sql`${t.totalCents} >= 0`),
  ],
);

/** Líneas de la orden con el precio congelado al reservar (un cambio de precio posterior no altera lo comprado). */
export const orderItems = pgTable(
  'order_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
    ticketTypeId: uuid('ticket_type_id').notNull().references(() => ticketTypes.id, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull(),
    unitPriceCents: integer('unit_price_cents').notNull(),
  },
  (t) => [uniqueIndex('order_items_uq').on(t.orderId, t.ticketTypeId), check('order_items_qty', sql`${t.quantity} BETWEEN 1 AND 20`)],
);

/** Entradas emitidas al pagar: una por persona. `code` (128 bits aleatorios) es lo que lleva el QR. */
export const tickets = pgTable(
  'tickets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: varchar('code', { length: 32 }).notNull(),
    orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'restrict' }),
    ticketTypeId: uuid('ticket_type_id').notNull().references(() => ticketTypes.id, { onDelete: 'restrict' }),
    eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'restrict' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    status: ticketStatusEnum('status').notNull().default('valid'),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: stamps.createdAt,
  },
  (t) => [uniqueIndex('tickets_code_uq').on(t.code), index('tickets_user_idx').on(t.userId), index('tickets_order_idx').on(t.orderId)],
);

// ---- Tienda de ropa y accesorios (separada de la venta de entradas) ----

/** Productos de la tienda. El precio es por producto; talla y color van en las variantes, cada una con su stock. */
export const products = pgTable(
  'products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: varchar('slug', { length: 80 }).notNull(),
    name: varchar('name', { length: 80 }).notNull(),
    description: varchar('description', { length: 600 }),
    category: productCategoryEnum('category').notNull(),
    priceCents: integer('price_cents').notNull(),
    /** Foto del producto (nombre de archivo en assets/images o URL). Vacía = se muestra el marcador con el logo. */
    image: varchar('image', { length: 300 }),
    published: boolean('published').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    ...stamps,
  },
  (t) => [uniqueIndex('products_slug_uq').on(t.slug), check('products_price', sql`${t.priceCents} > 0`)],
);

/**
 * Una combinación de talla y color con su stock. `''` = sin talla (talla única) o sin color.
 * El stock baja al reservar con un UPDATE condicionado (`stock >= n`) y vuelve si la reserva vence o se cancela.
 */
export const productVariants = pgTable(
  'product_variants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    productId: uuid('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
    size: varchar('size', { length: 12 }).notNull().default(''),
    color: varchar('color', { length: 30 }).notNull().default(''),
    stock: integer('stock').notNull().default(0),
    sortOrder: integer('sort_order').notNull().default(0),
    ...stamps,
  },
  (t) => [
    uniqueIndex('product_variants_uq').on(t.productId, t.size, t.color),
    index('product_variants_product_idx').on(t.productId),
    check('product_variants_stock', sql`${t.stock} >= 0`),
  ],
);

/**
 * Pedidos de la tienda. Igual que las entradas: `pending` retiene stock hasta `expires_at`, se paga una sola vez
 * y `(user_id, idempotency_key)` evita pedidos dobles. La entrega es recojo o envío (con dirección y costo por ciudad).
 */
export const storeOrders = pgTable(
  'store_orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: varchar('code', { length: 12 }).notNull(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    status: orderStatusEnum('status').notNull().default('pending'),
    subtotalCents: integer('subtotal_cents').notNull(),
    shippingCents: integer('shipping_cents').notNull().default(0),
    totalCents: integer('total_cents').notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('BOB'),
    fulfillment: fulfillmentEnum('fulfillment').notNull(),
    recipient: varchar('recipient', { length: 120 }).notNull(),
    phone: varchar('phone', { length: 30 }).notNull(),
    city: varchar('city', { length: 40 }),
    address: varchar('address', { length: 200 }),
    reference: varchar('reference', { length: 200 }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 64 }),
    paymentProvider: varchar('payment_provider', { length: 30 }),
    paymentRef: varchar('payment_ref', { length: 100 }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    ...stamps,
  },
  (t) => [
    uniqueIndex('store_orders_code_uq').on(t.code),
    uniqueIndex('store_orders_idem_uq').on(t.userId, t.idempotencyKey),
    uniqueIndex('store_orders_payment_ref_uq').on(t.paymentProvider, t.paymentRef),
    index('store_orders_user_idx').on(t.userId, t.createdAt),
    index('store_orders_pending_idx').on(t.status, t.expiresAt),
    check('store_orders_total', sql`${t.totalCents} = ${t.subtotalCents} + ${t.shippingCents} AND ${t.subtotalCents} > 0 AND ${t.shippingCents} >= 0`),
    check('store_orders_delivery', sql`${t.fulfillment} = 'pickup' OR (${t.city} IS NOT NULL AND ${t.address} IS NOT NULL)`),
  ],
);

/** Líneas del pedido. Nombre, talla, color y precio quedan copiados: si el producto cambia después, el pedido no. */
export const storeOrderItems = pgTable(
  'store_order_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id').notNull().references(() => storeOrders.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id').notNull().references(() => productVariants.id, { onDelete: 'restrict' }),
    productName: varchar('product_name', { length: 80 }).notNull(),
    size: varchar('size', { length: 12 }).notNull(),
    color: varchar('color', { length: 30 }).notNull(),
    quantity: integer('quantity').notNull(),
    unitPriceCents: integer('unit_price_cents').notNull(),
  },
  (t) => [uniqueIndex('store_order_items_uq').on(t.orderId, t.variantId), check('store_order_items_qty', sql`${t.quantity} BETWEEN 1 AND 10`)],
);

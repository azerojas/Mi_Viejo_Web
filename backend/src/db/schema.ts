import { sql } from 'drizzle-orm';
import { boolean, check, date, index, inet, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';

export const roleEnum = pgEnum('user_role', ['member', 'guide', 'admin']);
export const userStatusEnum = pgEnum('user_status', ['invited', 'active', 'disabled']);
export const tokenTypeEnum = pgEnum('auth_token_type', ['invite', 'reset']);
export const enrollmentStatusEnum = pgEnum('enrollment_status', ['confirmed', 'cancelled']);
export const joinStatusEnum = pgEnum('join_request_status', ['pending', 'approved', 'rejected']);

const stamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
};

/** Miembros, guías y administradores. El correo se guarda en minúsculas; el índice único lo hace la llave de ingreso. */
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

/** Eventos. `seatsTaken` nunca supera `capacity` (restricción en la BD, no solo en el código). */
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
    published: boolean('published').notNull().default(true),
    ...stamps,
  },
  (t) => [
    uniqueIndex('events_slug_uq').on(t.slug),
    index('events_public_idx').on(t.published, t.date),
    check('events_capacity_positive', sql`${t.capacity} IS NULL OR ${t.capacity} > 0`),
    check('events_seats_range', sql`${t.seatsTaken} >= 0 AND (${t.capacity} IS NULL OR ${t.seatsTaken} <= ${t.capacity})`),
  ],
);

/** Inscripciones. La clave única (evento, usuario) hace que inscribirse dos veces sea imposible (idempotencia). */
export const enrollments = pgTable(
  'enrollments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'restrict' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    status: enrollmentStatusEnum('status').notNull().default('confirmed'),
    ...stamps,
  },
  (t) => [uniqueIndex('enrollments_event_user_uq').on(t.eventId, t.userId), index('enrollments_user_idx').on(t.userId)],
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

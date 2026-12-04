import { HttpStatus, Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { and, asc, count, desc, eq, gt, gte, isNull, lt, or, sql } from 'drizzle-orm';
import { ApiError, Conflict, NotFound } from '../../common/errors';
import { todayInBolivia } from '../../common/media';
import { formatMoney } from '../../common/money';
import { paged, type Page } from '../../common/schemas';
import { ENV, type Env } from '../../config/env';
import { InjectDb, pgCode, type Db } from '../../db/database';
import { enrollments, events, ticketTypes, users } from '../../db/schema';
import { CacheService } from '../../infra/cache';
import { JobQueue } from '../../infra/queue';
import { AuditService } from '../audit/audit.service';
import { PAYMENT_PROVIDER, type PaymentAction, type PaymentProvider } from '../shop/payments';
import type { CreateEventDto, EventQuery, UpdateEventDto } from './events.schemas';

type EventRow = typeof events.$inferSelect;
type EnrollmentRow = typeof enrollments.$inferSelect;
/** Minutos que una inscripción con costo retiene el cupo mientras se paga. */
export const ENROLL_HOLD_MINUTES = 15;
const CACHE_SPACE = 'events';
/** Lecturas públicas en caché 30 s: el cupo mostrado puede tardar eso en actualizarse, pero la inscripción siempre se valida en la BD. */
const CACHE_TTL = 30;

export const toPublicEvent = (e: EventRow) => ({
  id: e.id, slug: e.slug, title: e.title, description: e.description, date: e.date, time: e.time, place: e.place, address: e.address,
  category: e.category, image: e.image, capacity: e.capacity, seatsLeft: e.capacity === null ? null : e.capacity - e.seatsTaken, enrollmentOpen: e.enrollmentOpen,
  feeCents: e.feeCents, currency: e.currency,
});

/** Referencia visible de una inscripción (para el pago y el comprobante). El QR usa otro código, secreto. */
const enrollmentRef = (id: string) => `INS-${id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;

/** Lo que ve la persona de su inscripción. El código del QR solo aparece cuando está confirmada (pagada, si tiene costo). */
const toMyEnrollment = (r: EnrollmentRow, e: EventRow) => ({
  id: r.id, ref: enrollmentRef(r.id), status: r.status, code: r.status === 'confirmed' ? r.code : null, enrolledAt: r.createdAt,
  amountCents: r.amountCents, currency: r.currency, expiresAt: r.status === 'pending' ? r.expiresAt : null, paidAt: r.paidAt, event: toPublicEvent(e),
});

/** Código del QR de una inscripción: 128 bits al azar, como el de las entradas. */
const enrollmentCode = () => randomBytes(16).toString('base64url');

@Injectable()
export class EventsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Events');
  private timer?: NodeJS.Timeout;

  constructor(
    @InjectDb() private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    @Inject(PAYMENT_PROVIDER) private readonly payments: PaymentProvider,
    private readonly cache: CacheService,
    private readonly queue: JobQueue,
    private readonly audit: AuditService,
  ) {}

  /** Cada minuto vence las inscripciones con costo que no se pagaron a tiempo y devuelve su cupo. */
  onModuleInit(): void {
    if (this.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => this.expireStale().catch((err) => this.log.error({ err }, 'No se pudieron vencer las inscripciones')), 60_000);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  /** Lista pública: solo publicados; «upcoming» = de hoy en adelante o sin fecha. Sin fecha van al final. */
  list(q: EventQuery) {
    return this.cache.wrap(CACHE_SPACE, `list:${q.scope}:${q.page}:${q.limit}`, CACHE_TTL, async () => {
      const where = and(eq(events.published, true), q.scope === 'upcoming' ? or(isNull(events.date), gte(events.date, todayInBolivia())) : undefined);
      const [rows, [{ total }]] = await Promise.all([
        this.db.select().from(events).where(where).orderBy(sql`${events.date} ASC NULLS LAST`, asc(events.title)).limit(q.limit).offset((q.page - 1) * q.limit),
        this.db.select({ total: count() }).from(events).where(where),
      ]);
      return paged(rows.map(toPublicEvent), total, q);
    });
  }

  async bySlug(slug: string) {
    const found = await this.cache.wrap(CACHE_SPACE, `slug:${slug}`, CACHE_TTL, async () => {
      const [e] = await this.db.select().from(events).where(and(eq(events.slug, slug), eq(events.published, true)));
      return e ? toPublicEvent(e) : null;
    });
    if (!found) throw NotFound('Evento');
    return found;
  }

  /**
   * Inscripción atómica, idempotente y sin sobreventa:
   * 1. Si ya está inscrito, devuelve la inscripción (pulsar dos veces no duplica).
   * 2. Toma un cupo con un único UPDATE condicionado (`seats_taken < capacity`): PostgreSQL serializa los UPDATE
   *    sobre la misma fila, así que con 1000 personas a la vez nunca se venden más cupos que los que hay.
   * 3. Crea o reactiva la inscripción. Si dos peticiones del mismo usuario chocan, la clave única hace fallar
   *    una y su transacción devuelve el cupo (rollback).
   * 4. Si el evento tiene costo, la inscripción queda `pending` con el monto congelado y retiene el cupo
   *    `ENROLL_HOLD_MINUTES`; se confirma al pagar. Volver a pedirla mientras sigue vigente devuelve la misma.
   */
  async enroll(slug: string, userId: string) {
    const event = await this.requireOpen(slug);
    try {
      const result = await this.db.transaction(async (tx) => {
        const [existing] = await tx.select().from(enrollments).where(and(eq(enrollments.eventId, event.id), eq(enrollments.userId, userId))).for('update');
        if (existing?.status === 'confirmed') return { enrollment: existing, created: false };
        if (existing?.status === 'pending' && existing.expiresAt && existing.expiresAt > new Date()) return { enrollment: existing, created: false };
        const fee = event.feeCents
          ? { status: 'pending' as const, amountCents: event.feeCents, currency: event.currency, expiresAt: new Date(Date.now() + ENROLL_HOLD_MINUTES * 60_000) }
          : { status: 'confirmed' as const, amountCents: null, currency: null, expiresAt: null };
        const values = { ...fee, code: enrollmentCode(), paymentProvider: null, paymentRef: null, paidAt: null };
        // Una reserva vencida que el barrido aún no liberó conserva su cupo: se renueva sin tomar otro.
        if (existing?.status === 'pending') {
          const [renewed] = await tx.update(enrollments).set(values).where(eq(enrollments.id, existing.id)).returning();
          return { enrollment: renewed, created: true };
        }
        const [seat] = await tx
          .update(events)
          .set({ seatsTaken: sql`${events.seatsTaken} + 1` })
          .where(and(eq(events.id, event.id), eq(events.enrollmentOpen, true), or(isNull(events.capacity), sql`${events.seatsTaken} < ${events.capacity}`)))
          .returning({ id: events.id });
        if (!seat) throw Conflict('event_full', 'No quedan cupos para este evento.');
        const [enrollment] = existing
          ? await tx.update(enrollments).set(values).where(eq(enrollments.id, existing.id)).returning()
          : await tx.insert(enrollments).values({ eventId: event.id, userId, ...values }).returning();
        return { enrollment, created: true };
      });
      if (result.created && result.enrollment.status === 'confirmed') await this.notifyEnrollment(event, userId);
      return { ...result, event: { slug: event.slug, title: event.title } };
    } catch (err) {
      if (pgCode(err) === '23505') {
        const [e] = await this.db.select().from(enrollments).where(and(eq(enrollments.eventId, event.id), eq(enrollments.userId, userId)));
        return { enrollment: e, created: false, event: { slug: event.slug, title: event.title } };
      }
      throw err;
    }
  }

  /**
   * Cancelar devuelve el cupo en la misma transacción. Cancelar algo ya cancelado no hace nada (idempotente).
   * Una inscripción pagada no se cancela aquí (habría que devolver el dinero): se pide por WhatsApp.
   */
  async cancel(slug: string, userId: string): Promise<void> {
    const [event] = await this.db.select().from(events).where(eq(events.slug, slug));
    if (!event) throw NotFound('Evento');
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(enrollments)
        .set({ status: 'cancelled' })
        .where(and(eq(enrollments.eventId, event.id), eq(enrollments.userId, userId), or(eq(enrollments.status, 'pending'), and(eq(enrollments.status, 'confirmed'), isNull(enrollments.paidAt)))))
        .returning({ id: enrollments.id });
      if (row) {
        await tx.update(events).set({ seatsTaken: sql`${events.seatsTaken} - 1` }).where(eq(events.id, event.id));
        return;
      }
      const [paid] = await tx.select({ id: enrollments.id }).from(enrollments).where(and(eq(enrollments.eventId, event.id), eq(enrollments.userId, userId), eq(enrollments.status, 'confirmed')));
      if (paid) throw Conflict('enrollment_paid', 'Tu inscripción ya está pagada. Escríbenos por WhatsApp si necesitas cancelarla.');
    });
  }

  /** Vence las inscripciones con costo que pasaron su plazo sin pagarse y devuelve sus cupos. Devuelve cuántas venció. */
  async expireStale(): Promise<number> {
    return this.db.transaction(async (tx) => {
      const due = await tx
        .select({ id: enrollments.id, eventId: enrollments.eventId })
        .from(enrollments)
        .where(and(eq(enrollments.status, 'pending'), lt(enrollments.expiresAt, new Date())))
        .orderBy(asc(enrollments.expiresAt))
        .limit(200)
        .for('update', { skipLocked: true });
      for (const e of due) {
        await tx.update(enrollments).set({ status: 'cancelled' }).where(eq(enrollments.id, e.id));
        await tx.update(events).set({ seatsTaken: sql`${events.seatsTaken} - 1` }).where(eq(events.id, e.eventId));
      }
      return due.length;
    });
  }

  /** Confirmadas y las que esperan pago (vigentes). */
  async myEnrollments(userId: string) {
    const rows = await this.db
      .select({ enrollment: enrollments, event: events })
      .from(enrollments)
      .innerJoin(events, eq(enrollments.eventId, events.id))
      .where(and(eq(enrollments.userId, userId), or(eq(enrollments.status, 'confirmed'), and(eq(enrollments.status, 'pending'), gt(enrollments.expiresAt, new Date())))))
      .orderBy(sql`${events.date} ASC NULLS LAST`);
    return rows.map((r) => toMyEnrollment(r.enrollment, r.event));
  }

  /** Solo el dueño ve su inscripción: se busca por id y usuario a la vez (otra persona recibe 404). */
  async enrollmentFor(userId: string, id: string) {
    const [row] = await this.db.select({ enrollment: enrollments, event: events }).from(enrollments).innerJoin(events, eq(enrollments.eventId, events.id)).where(and(eq(enrollments.id, id), eq(enrollments.userId, userId)));
    if (!row) throw NotFound('Inscripción');
    return toMyEnrollment(row.enrollment, row.event);
  }

  // ---- Pago de inscripciones con costo (mismo proveedor que las entradas) ----

  async startPayment(userId: string, id: string): Promise<{ action: PaymentAction | { type: 'done' }; enrollment: Awaited<ReturnType<EventsService['enrollmentFor']>> }> {
    const [row] = await this.db.select({ enrollment: enrollments, event: events }).from(enrollments).innerJoin(events, eq(enrollments.eventId, events.id)).where(and(eq(enrollments.id, id), eq(enrollments.userId, userId)));
    if (!row) throw NotFound('Inscripción');
    const e = row.enrollment;
    if (e.status === 'confirmed') return { action: { type: 'done' }, enrollment: toMyEnrollment(e, row.event) };
    this.assertPayable(e);
    const { ref, action } = await this.payments.start({ orderId: e.id, code: enrollmentRef(e.id), amountCents: e.amountCents!, currency: e.currency!, description: `Inscripción ${row.event.title} (${enrollmentRef(e.id)})` });
    await this.db.update(enrollments).set({ paymentProvider: this.payments.name, paymentRef: ref }).where(and(eq(enrollments.id, e.id), eq(enrollments.status, 'pending')));
    return { action, enrollment: await this.enrollmentFor(userId, id) };
  }

  /** Pasarela de prueba: solo con el proveedor simulado, y solo el dueño confirma su propia inscripción. */
  async simulatedConfirm(userId: string, id: string, outcome: 'approved' | 'rejected') {
    if (this.payments.name !== 'simulated') throw NotFound();
    const [e] = await this.db.select().from(enrollments).where(and(eq(enrollments.id, id), eq(enrollments.userId, userId)));
    if (!e) throw NotFound('Inscripción');
    if (e.status !== 'confirmed') {
      this.assertPayable(e);
      if (e.paymentProvider !== 'simulated' || !e.paymentRef) throw Conflict('payment_not_started', 'Primero inicia el pago.');
      if (outcome === 'rejected') {
        await this.audit.record({ actorId: userId, action: 'enrollment.payment_rejected', entity: 'enrollment', entityId: e.id });
        throw new ApiError(HttpStatus.PAYMENT_REQUIRED, 'payment_rejected', 'El pago fue rechazado. Tu cupo sigue reservado: puedes intentarlo de nuevo.');
      }
      await this.confirmPaid(e.id, 'simulated', e.paymentRef, e.amountCents!);
    }
    return this.enrollmentFor(userId, id);
  }

  private assertPayable(e: EnrollmentRow): void {
    if (e.status === 'cancelled') throw Conflict('enrollment_cancelled', 'Esta inscripción fue cancelada o venció. Vuelve a inscribirte.');
    if (!e.expiresAt || e.expiresAt <= new Date()) throw Conflict('enrollment_expired', 'Se acabó el tiempo para pagar y el cupo se liberó. Vuelve a inscribirte.');
  }

  /**
   * Confirma el pago de una inscripción. Idempotente y a prueba de carreras (como las entradas): el UPDATE exige
   * `pending`, el mismo proveedor, la misma referencia y el mismo monto. Es el punto de entrada para el webhook real.
   */
  async confirmPaid(id: string, provider: string, ref: string, amountCents: number): Promise<{ confirmed: boolean }> {
    const [e] = await this.db
      .update(enrollments)
      .set({ status: 'confirmed', paidAt: new Date() })
      .where(and(eq(enrollments.id, id), eq(enrollments.status, 'pending'), eq(enrollments.paymentProvider, provider), eq(enrollments.paymentRef, ref), eq(enrollments.amountCents, amountCents)))
      .returning();
    if (!e) {
      const [current] = await this.db.select().from(enrollments).where(eq(enrollments.id, id));
      if (current?.status === 'confirmed' && current.paymentRef === ref) return { confirmed: false };
      await this.audit.record({ action: 'enrollment.payment_unmatched', entity: 'enrollment', entityId: id, meta: { provider, status: current?.status ?? 'missing', amountCents } });
      throw Conflict('payment_unmatched', 'No pudimos aplicar el pago a esta inscripción. Escríbenos para revisarlo.');
    }
    await this.audit.record({ actorId: e.userId, action: 'enrollment.paid', entity: 'enrollment', entityId: e.id, meta: { provider, amountCents, currency: e.currency } });
    const [event] = await this.db.select().from(events).where(eq(events.id, e.eventId));
    if (event) await this.notifyEnrollment(event, e.userId, formatMoney(e.amountCents!, e.currency!));
    return { confirmed: true };
  }

  private async requireOpen(slug: string): Promise<EventRow> {
    const [event] = await this.db.select().from(events).where(and(eq(events.slug, slug), eq(events.published, true)));
    if (!event) throw NotFound('Evento');
    if (!event.enrollmentOpen) throw Conflict('enrollment_closed', 'Las inscripciones para este evento están cerradas.');
    if (event.date && event.date < todayInBolivia()) throw Conflict('event_past', 'Este evento ya pasó.');
    // Un evento con venta de entradas no admite la inscripción gratuita (no se puede saltar la compra).
    const [paid] = await this.db.select({ id: ticketTypes.id }).from(ticketTypes).where(eq(ticketTypes.eventId, event.id)).limit(1);
    if (paid) throw Conflict('tickets_required', 'Este evento tiene venta de entradas.');
    return event;
  }

  private async notifyEnrollment(event: EventRow, userId: string, paid?: string): Promise<void> {
    const [u] = await this.db.select({ email: users.email, fullName: users.fullName }).from(users).where(eq(users.id, userId));
    if (u) await this.queue.mail({ template: 'enrollment', to: u.email, data: { name: u.fullName, event: event.title, date: event.date ?? 'Fecha por confirmar', place: event.place, link: `${this.env.FRONTEND_URL}/mis-compras/`, ...(paid ? { paid } : {}) } });
  }

  // ---- Administración ----

  async adminList(p: Page) {
    const [rows, [{ total }]] = await Promise.all([
      this.db.select().from(events).orderBy(desc(events.createdAt)).limit(p.limit).offset((p.page - 1) * p.limit),
      this.db.select({ total: count() }).from(events),
    ]);
    return paged(rows.map((e) => ({ ...toPublicEvent(e), seatsTaken: e.seatsTaken, published: e.published })), total, p);
  }

  async create(dto: CreateEventDto, actorId: string, ip: string) {
    try {
      const [e] = await this.db.insert(events).values(dto).returning();
      await this.audit.record({ actorId, action: 'event.create', entity: 'event', entityId: e.id, ip });
      await this.cache.invalidate(CACHE_SPACE);
      return e;
    } catch (err) {
      if (pgCode(err) === '23505') throw Conflict('slug_taken', 'Ya existe un evento con ese identificador.');
      throw err;
    }
  }

  async update(id: string, dto: UpdateEventDto, actorId: string, ip: string) {
    try {
      const [e] = await this.db.update(events).set(dto).where(eq(events.id, id)).returning();
      if (!e) throw NotFound('Evento');
      await this.audit.record({ actorId, action: 'event.update', entity: 'event', entityId: id, meta: { fields: Object.keys(dto) }, ip });
      await this.cache.invalidate(CACHE_SPACE);
      return e;
    } catch (err) {
      if (pgCode(err) === '23505') throw Conflict('slug_taken', 'Ya existe un evento con ese identificador.');
      if (pgCode(err) === '23514') throw Conflict('capacity_below_taken', 'El cupo no puede ser menor que las inscripciones ya confirmadas.');
      throw err;
    }
  }

  /** Un evento con inscripciones no se borra (se despublica): así no se pierde el historial. */
  async remove(id: string, actorId: string, ip: string): Promise<void> {
    const [{ total }] = await this.db.select({ total: count() }).from(enrollments).where(eq(enrollments.eventId, id));
    if (total > 0) throw new ApiError(HttpStatus.CONFLICT, 'event_has_enrollments', 'El evento tiene inscripciones: despublícalo en lugar de borrarlo.');
    const [e] = await this.db.delete(events).where(eq(events.id, id)).returning({ id: events.id });
    if (!e) throw NotFound('Evento');
    await this.audit.record({ actorId, action: 'event.delete', entity: 'event', entityId: id, ip });
    await this.cache.invalidate(CACHE_SPACE);
  }

  async enrollmentsOf(id: string, p: Page) {
    const where = and(eq(enrollments.eventId, id), eq(enrollments.status, 'confirmed'));
    const [rows, [{ total }]] = await Promise.all([
      this.db
        .select({ id: enrollments.id, enrolledAt: enrollments.createdAt, amountCents: enrollments.amountCents, currency: enrollments.currency, paidAt: enrollments.paidAt, userId: users.id, fullName: users.fullName, email: users.email, phone: users.phone, branch: users.branch, row: users.row })
        .from(enrollments)
        .innerJoin(users, eq(enrollments.userId, users.id))
        .where(where)
        .orderBy(asc(enrollments.createdAt))
        .limit(p.limit)
        .offset((p.page - 1) * p.limit),
      this.db.select({ total: count() }).from(enrollments).where(where),
    ]);
    return paged(rows, total, p);
  }
}

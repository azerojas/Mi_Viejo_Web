import { HttpStatus, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gte, isNull, or, sql } from 'drizzle-orm';
import { ApiError, Conflict, NotFound } from '../../common/errors';
import { todayInBolivia } from '../../common/media';
import { paged, type Page } from '../../common/schemas';
import { InjectDb, pgCode, type Db } from '../../db/database';
import { enrollments, events, users } from '../../db/schema';
import { CacheService } from '../../infra/cache';
import { JobQueue } from '../../infra/queue';
import { AuditService } from '../audit/audit.service';
import type { CreateEventDto, EventQuery, UpdateEventDto } from './events.schemas';

type EventRow = typeof events.$inferSelect;
const CACHE_SPACE = 'events';
/** Lecturas públicas en caché 30 s: el cupo mostrado puede tardar eso en actualizarse, pero la inscripción siempre se valida en la BD. */
const CACHE_TTL = 30;

export const toPublicEvent = (e: EventRow) => ({
  id: e.id, slug: e.slug, title: e.title, description: e.description, date: e.date, time: e.time, place: e.place, address: e.address,
  category: e.category, image: e.image, capacity: e.capacity, seatsLeft: e.capacity === null ? null : e.capacity - e.seatsTaken, enrollmentOpen: e.enrollmentOpen,
});

@Injectable()
export class EventsService {
  constructor(@InjectDb() private readonly db: Db, private readonly cache: CacheService, private readonly queue: JobQueue, private readonly audit: AuditService) {}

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
   */
  async enroll(slug: string, userId: string) {
    const event = await this.requireOpen(slug);
    try {
      const result = await this.db.transaction(async (tx) => {
        const [existing] = await tx.select().from(enrollments).where(and(eq(enrollments.eventId, event.id), eq(enrollments.userId, userId))).for('update');
        if (existing?.status === 'confirmed') return { enrollment: existing, created: false };
        const [seat] = await tx
          .update(events)
          .set({ seatsTaken: sql`${events.seatsTaken} + 1` })
          .where(and(eq(events.id, event.id), eq(events.enrollmentOpen, true), or(isNull(events.capacity), sql`${events.seatsTaken} < ${events.capacity}`)))
          .returning({ id: events.id });
        if (!seat) throw Conflict('event_full', 'No quedan cupos para este evento.');
        const [enrollment] = existing
          ? await tx.update(enrollments).set({ status: 'confirmed' }).where(eq(enrollments.id, existing.id)).returning()
          : await tx.insert(enrollments).values({ eventId: event.id, userId }).returning();
        return { enrollment, created: true };
      });
      if (result.created) await this.notifyEnrollment(event, userId);
      return { ...result, event: { slug: event.slug, title: event.title } };
    } catch (err) {
      if (pgCode(err) === '23505') {
        const [e] = await this.db.select().from(enrollments).where(and(eq(enrollments.eventId, event.id), eq(enrollments.userId, userId)));
        return { enrollment: e, created: false, event: { slug: event.slug, title: event.title } };
      }
      throw err;
    }
  }

  /** Cancelar devuelve el cupo en la misma transacción. Cancelar algo ya cancelado no hace nada (idempotente). */
  async cancel(slug: string, userId: string): Promise<void> {
    const [event] = await this.db.select().from(events).where(eq(events.slug, slug));
    if (!event) throw NotFound('Evento');
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(enrollments)
        .set({ status: 'cancelled' })
        .where(and(eq(enrollments.eventId, event.id), eq(enrollments.userId, userId), eq(enrollments.status, 'confirmed')))
        .returning({ id: enrollments.id });
      if (row) await tx.update(events).set({ seatsTaken: sql`${events.seatsTaken} - 1` }).where(eq(events.id, event.id));
    });
  }

  async myEnrollments(userId: string) {
    const rows = await this.db
      .select({ enrollmentId: enrollments.id, status: enrollments.status, enrolledAt: enrollments.createdAt, event: events })
      .from(enrollments)
      .innerJoin(events, eq(enrollments.eventId, events.id))
      .where(and(eq(enrollments.userId, userId), eq(enrollments.status, 'confirmed')))
      .orderBy(sql`${events.date} ASC NULLS LAST`);
    return rows.map((r) => ({ id: r.enrollmentId, status: r.status, enrolledAt: r.enrolledAt, event: toPublicEvent(r.event) }));
  }

  private async requireOpen(slug: string): Promise<EventRow> {
    const [event] = await this.db.select().from(events).where(and(eq(events.slug, slug), eq(events.published, true)));
    if (!event) throw NotFound('Evento');
    if (!event.enrollmentOpen) throw Conflict('enrollment_closed', 'Las inscripciones para este evento están cerradas.');
    if (event.date && event.date < todayInBolivia()) throw Conflict('event_past', 'Este evento ya pasó.');
    return event;
  }

  private async notifyEnrollment(event: EventRow, userId: string): Promise<void> {
    const [u] = await this.db.select({ email: users.email, fullName: users.fullName }).from(users).where(eq(users.id, userId));
    if (u) await this.queue.mail({ template: 'enrollment', to: u.email, data: { name: u.fullName, event: event.title, date: event.date ?? 'Fecha por confirmar', place: event.place } });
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
        .select({ id: enrollments.id, enrolledAt: enrollments.createdAt, userId: users.id, fullName: users.fullName, email: users.email, phone: users.phone, branch: users.branch, row: users.row })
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

import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, gt } from 'drizzle-orm';
import { hmac } from '../../common/crypto';
import { Conflict, NotFound } from '../../common/errors';
import { paged } from '../../common/schemas';
import { ENV, Env } from '../../config/env';
import { InjectDb, pgCode, type Db } from '../../db/database';
import { joinRequests, users } from '../../db/schema';
import { JobQueue } from '../../infra/queue';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import type { JoinQuery, JoinRequestDto } from './join-requests.schemas';

@Injectable()
export class JoinRequestsService {
  constructor(
    @InjectDb() private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly auth: AuthService,
    private readonly queue: JobQueue,
    private readonly audit: AuditService,
  ) {}

  /**
   * Envío público. La respuesta es la misma en todos los casos (guardada, duplicada o bot), así el formulario
   * no sirve para averiguar quién ya se inscribió ni le avisa al bot que fue detectado.
   */
  async submit(dto: JoinRequestDto, ip: string): Promise<void> {
    if (dto.website) return;
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [{ recent }] = await this.db
      .select({ recent: count() })
      .from(joinRequests)
      .where(and(eq(joinRequests.email, dto.email), eq(joinRequests.status, 'pending'), gt(joinRequests.createdAt, dayAgo)));
    if (recent > 0) return;
    await this.db.insert(joinRequests).values({
      fullName: dto.name, email: dto.email, phone: dto.phone, branch: dto.filial, experience: dto.experiencia,
      preferredRow: dto.fila ?? null, message: dto.message || null, consentAt: new Date(), ipHash: hmac(this.env.IP_HASH_SECRET, ip),
    });
    await this.queue.mail({ template: 'join-received', to: dto.email, data: { name: dto.name } });
  }

  async list(q: JoinQuery) {
    const where = eq(joinRequests.status, q.status);
    const [rows, [{ total }]] = await Promise.all([
      this.db
        .select({ id: joinRequests.id, fullName: joinRequests.fullName, email: joinRequests.email, phone: joinRequests.phone, branch: joinRequests.branch, experience: joinRequests.experience, preferredRow: joinRequests.preferredRow, message: joinRequests.message, status: joinRequests.status, createdAt: joinRequests.createdAt, reviewedAt: joinRequests.reviewedAt })
        .from(joinRequests).where(where).orderBy(desc(joinRequests.createdAt)).limit(q.limit).offset((q.page - 1) * q.limit),
      this.db.select({ total: count() }).from(joinRequests).where(where),
    ]);
    return paged(rows, total, q);
  }

  /**
   * Aprobar: en una transacción marca la solicitud (solo si sigue pendiente: dos administradores a la vez no la aprueban
   * dos veces), crea la cuenta invitada y emite la invitación. El correo sale por la cola.
   */
  async approve(id: string, role: 'member' | 'guide', actorId: string, ip: string) {
    try {
      return await this.db.transaction(async (tx) => {
        const [req] = await tx
          .update(joinRequests)
          .set({ status: 'approved', reviewedBy: actorId, reviewedAt: new Date() })
          .where(and(eq(joinRequests.id, id), eq(joinRequests.status, 'pending')))
          .returning();
        if (!req) {
          const [exists] = await tx.select({ id: joinRequests.id }).from(joinRequests).where(eq(joinRequests.id, id));
          throw exists ? Conflict('already_reviewed', 'Esta solicitud ya fue revisada.') : NotFound('Solicitud');
        }
        const profile = { phone: req.phone, branch: req.branch, row: req.preferredRow && req.preferredRow !== 'Aún no sé' ? req.preferredRow : null, role };
        const [fraterno] = await tx.select().from(users).where(and(eq(users.email, req.email), eq(users.role, 'fraterno')));
        let user: typeof users.$inferSelect;
        if (fraterno) {
          // Ya tenía cuenta de fraterno: pasa a la comparsa con la misma cuenta. Si no había confirmado su correo,
          // recibe la invitación (que también le permite crear la contraseña).
          const status = fraterno.status === 'unverified' ? 'invited' : fraterno.status;
          [user] = await tx.update(users).set({ ...profile, status }).where(eq(users.id, fraterno.id)).returning();
          if (status === 'invited') await this.auth.sendInvite(user, tx);
        } else {
          [user] = await tx.insert(users).values({ email: req.email, fullName: req.fullName, ...profile, status: 'invited' }).returning();
          await this.auth.sendInvite(user, tx);
        }
        await this.audit.record({ actorId, action: 'join.approve', entity: 'join_request', entityId: id, meta: { userId: user.id, role }, ip }, tx);
        return { userId: user.id, email: user.email, status: user.status };
      });
    } catch (err) {
      if (pgCode(err) === '23505') throw Conflict('email_taken', 'Ya existe una cuenta con ese correo.');
      throw err;
    }
  }

  async reject(id: string, actorId: string, ip: string): Promise<void> {
    const [req] = await this.db
      .update(joinRequests)
      .set({ status: 'rejected', reviewedBy: actorId, reviewedAt: new Date() })
      .where(and(eq(joinRequests.id, id), eq(joinRequests.status, 'pending')))
      .returning({ id: joinRequests.id });
    if (!req) throw Conflict('already_reviewed', 'La solicitud no existe o ya fue revisada.');
    await this.audit.record({ actorId, action: 'join.reject', entity: 'join_request', entityId: id, ip });
  }
}

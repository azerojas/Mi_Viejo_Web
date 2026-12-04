import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { ApiError, BadRequest, Unauthorized } from '../../common/errors';
import { ENV, Env } from '../../config/env';
import { InjectDb, type Db, type DbOrTx } from '../../db/database';
import { auditLogs, authTokens, users } from '../../db/schema';
import { JobQueue } from '../../infra/queue';
import { AuditService } from '../audit/audit.service';
import { PasswordService } from './password.service';
import type { RegisterDto } from './auth.schemas';
import { ACCESS_TTL_SECONDS, TokenService } from './token.service';

export const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
const INVITE_TTL_MS = 72 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
/** Entre dos correos de recuperación para la misma cuenta (frena el bombardeo de correos desde muchas IPs). */
const RESET_COOLDOWN_MS = 2 * 60 * 1000;

const INVALID = () => new ApiError(HttpStatus.UNAUTHORIZED, 'invalid_credentials', 'Correo o contraseña incorrectos.');
const BAD_LINK = () => BadRequest('invalid_token', 'El enlace no es válido o ya venció. Pide uno nuevo.');

export type PublicUser = Pick<typeof users.$inferSelect, 'id' | 'email' | 'fullName' | 'phone' | 'branch' | 'row' | 'role' | 'status'>;
export const toPublicUser = (u: typeof users.$inferSelect): PublicUser => ({ id: u.id, email: u.email, fullName: u.fullName, phone: u.phone, branch: u.branch, row: u.row, role: u.role, status: u.status });

export interface Session { accessToken: string; expiresIn: number; refreshToken: string; user: PublicUser }
interface Ctx { ip: string; userAgent: string }

@Injectable()
export class AuthService {
  constructor(
    @InjectDb() private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly queue: JobQueue,
    private readonly audit: AuditService,
  ) {}

  /**
   * Ingreso. Mismo mensaje y tiempo de respuesta si el correo no existe o la contraseña falla (no se puede
   * averiguar qué correos están registrados). Tras 5 fallos seguidos la cuenta se bloquea 15 minutos.
   */
  async login(email: string, password: string, ctx: Ctx): Promise<Session> {
    const [user] = await this.db.select().from(users).where(eq(users.email, email));
    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      await this.passwords.verify(null, password);
      throw new ApiError(HttpStatus.TOO_MANY_REQUESTS, 'account_locked', 'Demasiados intentos fallidos. Vuelve a intentarlo en unos minutos.');
    }
    const ok = await this.passwords.verify(user?.passwordHash, password);
    if (!user || !ok) {
      if (user) await this.registerFailure(user.id, ctx);
      throw INVALID();
    }
    if (user.status !== 'active') throw INVALID();

    await this.db.update(users).set({ failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() }).where(eq(users.id, user.id));
    await this.audit.record({ actorId: user.id, action: 'auth.login', ip: ctx.ip });
    return this.session(user, ctx.userAgent);
  }

  /** Conteo atómico de fallos: si el bloqueo anterior ya venció, el conteo vuelve a empezar. */
  private async registerFailure(userId: string, ctx: Ctx): Promise<void> {
    const expired = sql`(${users.lockedUntil} IS NOT NULL AND ${users.lockedUntil} < now())`;
    const next = sql`(CASE WHEN ${expired} THEN 1 ELSE ${users.failedLogins} + 1 END)`;
    const [row] = await this.db
      .update(users)
      .set({
        failedLogins: next,
        lockedUntil: sql`CASE WHEN ${next} >= ${MAX_FAILED_LOGINS} THEN now() + make_interval(mins => ${LOCK_MINUTES}) WHEN ${expired} THEN NULL ELSE ${users.lockedUntil} END`,
      })
      .where(eq(users.id, userId))
      .returning({ failedLogins: users.failedLogins });
    if (row && row.failedLogins >= MAX_FAILED_LOGINS) await this.audit.record({ actorId: userId, action: 'auth.locked', ip: ctx.ip });
  }

  async refresh(refreshToken: string, ctx: Ctx): Promise<Session> {
    const result = await this.tokens.rotate(refreshToken, ctx.userAgent);
    if (!result.ok) {
      if (result.reason === 'reused') await this.audit.record({ action: 'auth.refresh_reuse', ip: ctx.ip });
      throw Unauthorized('Tu sesión venció. Vuelve a ingresar.');
    }
    const [user] = await this.db.select().from(users).where(eq(users.id, result.userId));
    if (!user || user.status !== 'active') {
      await this.tokens.revokeFamilyOf(result.token);
      throw Unauthorized('Tu sesión venció. Vuelve a ingresar.');
    }
    return { accessToken: this.tokens.signAccess(user), expiresIn: ACCESS_TTL_SECONDS, refreshToken: result.token, user: toPublicUser(user) };
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (refreshToken) await this.tokens.revokeFamilyOf(refreshToken);
  }

  async me(userId: string): Promise<PublicUser> {
    const [user] = await this.db.select().from(users).where(eq(users.id, userId));
    if (!user || user.status !== 'active') throw Unauthorized();
    return toPublicUser(user);
  }

  /** Cambia el nombre y el celular de la propia cuenta (nada más: el resto lo administra Mi Viejo). */
  async updateProfile(userId: string, dto: { fullName?: string; phone?: string | null }, ip: string): Promise<PublicUser> {
    const set: Partial<typeof users.$inferInsert> = {};
    if (dto.fullName !== undefined) set.fullName = dto.fullName;
    if (dto.phone !== undefined) set.phone = dto.phone;
    const user = await this.db.transaction(async (tx) => {
      const [row] = await tx.update(users).set(set).where(and(eq(users.id, userId), eq(users.status, 'active'))).returning();
      if (!row) throw Unauthorized();
      await this.audit.record({ actorId: userId, action: 'auth.profile_updated', ip }, tx);
      return row;
    });
    return toPublicUser(user);
  }

  /** Invitación: se envía al aprobar una solicitud. El usuario define su contraseña con el enlace. */
  async sendInvite(user: { id: string; email: string; fullName: string }, tx: DbOrTx): Promise<void> {
    const token = await this.tokens.issueOneTime(user.id, 'invite', INVITE_TTL_MS, tx);
    await this.queue.mail({ template: 'invite', to: user.email, data: { name: user.fullName, link: `${this.env.FRONTEND_URL}/activar/?token=${token}` } });
  }

  async acceptInvite(token: string, password: string, ctx: Ctx): Promise<Session> {
    const hash = await this.passwords.hash(password);
    const user = await this.db.transaction(async (tx) => {
      const userId = await this.tokens.consumeOneTime(token, 'invite', tx);
      if (!userId) throw BAD_LINK();
      // Solo una cuenta todavía invitada se activa: si un administrador la desactivó, el enlace ya no sirve.
      const [u] = await tx.update(users).set({ passwordHash: hash, status: 'active', failedLogins: 0, lockedUntil: null }).where(and(eq(users.id, userId), eq(users.status, 'invited'))).returning();
      if (!u) throw BAD_LINK();
      await this.audit.record({ actorId: u.id, action: 'auth.invite_accepted', ip: ctx.ip }, tx);
      return u;
    });
    return this.session(user, ctx.userAgent);
  }

  /**
   * Registro de fraterno. Responde siempre igual, exista o no el correo: no se puede averiguar quién tiene cuenta.
   * - Correo nuevo: cuenta `unverified` sin contraseña y enlace de confirmación. La contraseña se crea al abrirlo,
   *   así que solo quien controla el correo puede fijarla (nadie puede «apartar» la cuenta de otra persona con su clave).
   * - Cuenta sin confirmar: se reenvía el enlace (con enfriamiento).
   * - Cuenta existente: a su dueño le llega un aviso para ingresar (con enfriamiento), sin cambiar nada.
   */
  async register(dto: RegisterDto, ctx: Ctx): Promise<void> {
    if (dto.website) return;
    const [existing] = await this.db.select().from(users).where(eq(users.email, dto.email));
    if (existing) {
      if (existing.status === 'unverified') await this.sendVerify(existing, dto.returnTo);
      else if (existing.status === 'active' && !(await this.recently(existing.id, 'auth.register_existing'))) {
        await this.queue.mail({ template: 'account-exists', to: existing.email, data: { name: existing.fullName, link: `${this.env.FRONTEND_URL}/ingresar/` } });
        await this.audit.record({ actorId: existing.id, action: 'auth.register_existing', ip: ctx.ip });
      }
      return;
    }
    const [user] = await this.db
      .insert(users)
      .values({ email: dto.email, fullName: dto.fullName, phone: dto.phone ?? null, role: 'fraterno', status: 'unverified', termsAcceptedAt: new Date() })
      .onConflictDoNothing()
      .returning();
    if (!user) return; // otra petición la creó en el mismo instante
    await this.sendVerify(user, dto.returnTo);
    await this.audit.record({ actorId: user.id, action: 'auth.register', ip: ctx.ip });
  }

  private async sendVerify(user: typeof users.$inferSelect, returnTo?: string): Promise<void> {
    if (await this.recentToken(user.id, 'verify')) return;
    const token = await this.tokens.issueOneTime(user.id, 'verify', VERIFY_TTL_MS);
    const back = returnTo ? `&volver=${encodeURIComponent(returnTo)}` : '';
    await this.queue.mail({ template: 'verify', to: user.email, data: { name: user.fullName, link: `${this.env.FRONTEND_URL}/confirmar/?token=${token}${back}` } });
  }

  /** Confirma el correo con el enlace y crea la contraseña: la cuenta queda activa y con sesión iniciada. */
  async verifyEmail(token: string, password: string, ctx: Ctx): Promise<Session> {
    const hash = await this.passwords.hash(password);
    const user = await this.db.transaction(async (tx) => {
      const userId = await this.tokens.consumeOneTime(token, 'verify', tx);
      if (!userId) throw BAD_LINK();
      const [u] = await tx.update(users).set({ passwordHash: hash, status: 'active', failedLogins: 0, lockedUntil: null }).where(and(eq(users.id, userId), eq(users.status, 'unverified'))).returning();
      if (!u) throw BAD_LINK();
      await this.audit.record({ actorId: u.id, action: 'auth.email_verified', ip: ctx.ip }, tx);
      return u;
    });
    return this.session(user, ctx.userAgent);
  }

  /** ¿Se emitió hace poco un enlace de este tipo para la cuenta? (frena el bombardeo de correos a una bandeja). */
  private async recentToken(userId: string, type: 'reset' | 'verify'): Promise<boolean> {
    const [row] = await this.db
      .select({ id: authTokens.id })
      .from(authTokens)
      .where(and(eq(authTokens.userId, userId), eq(authTokens.type, type), isNull(authTokens.usedAt), gt(authTokens.createdAt, new Date(Date.now() - RESET_COOLDOWN_MS))));
    return !!row;
  }

  private async recently(userId: string, action: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: auditLogs.id })
      .from(auditLogs)
      .where(and(eq(auditLogs.actorId, userId), eq(auditLogs.action, action), gt(auditLogs.createdAt, new Date(Date.now() - 10 * 60_000))));
    return !!row;
  }

  /** Siempre responde igual (exista o no la cuenta). Solo las cuentas activas reciben el correo. */
  async forgotPassword(email: string, ctx: Ctx): Promise<void> {
    const [user] = await this.db.select().from(users).where(eq(users.email, email));
    if (!user || user.status !== 'active') return;
    if (await this.recentToken(user.id, 'reset')) return;
    const token = await this.tokens.issueOneTime(user.id, 'reset', RESET_TTL_MS);
    await this.queue.mail({ template: 'reset', to: user.email, data: { name: user.fullName, link: `${this.env.FRONTEND_URL}/restablecer/?token=${token}` } });
    await this.audit.record({ actorId: user.id, action: 'auth.reset_requested', ip: ctx.ip });
  }

  /** Nueva contraseña con el enlace: cierra todas las sesiones abiertas (por si la cuenta estaba comprometida). */
  async resetPassword(token: string, password: string, ctx: Ctx): Promise<void> {
    const hash = await this.passwords.hash(password);
    await this.db.transaction(async (tx) => {
      const userId = await this.tokens.consumeOneTime(token, 'reset', tx);
      if (!userId) throw BAD_LINK();
      await tx.update(users).set({ passwordHash: hash, failedLogins: 0, lockedUntil: null }).where(eq(users.id, userId));
      await this.tokens.revokeAllForUser(userId, tx);
      await this.audit.record({ actorId: userId, action: 'auth.password_reset', ip: ctx.ip }, tx);
    });
  }

  async changePassword(userId: string, current: string, next: string, ctx: Ctx): Promise<Session> {
    const [user] = await this.db.select().from(users).where(eq(users.id, userId));
    if (!user || !(await this.passwords.verify(user.passwordHash, current))) throw new ApiError(HttpStatus.BAD_REQUEST, 'invalid_password', 'La contraseña actual no es correcta.');
    const hash = await this.passwords.hash(next);
    await this.db.transaction(async (tx) => {
      await tx.update(users).set({ passwordHash: hash }).where(eq(users.id, userId));
      await this.tokens.revokeAllForUser(userId, tx);
      await this.audit.record({ actorId: userId, action: 'auth.password_changed', ip: ctx.ip }, tx);
    });
    return this.session(user, ctx.userAgent);
  }

  private async session(user: typeof users.$inferSelect, userAgent: string): Promise<Session> {
    const refresh = await this.tokens.issueRefresh(user.id, userAgent);
    return { accessToken: this.tokens.signAccess(user), expiresIn: ACCESS_TTL_SECONDS, refreshToken: refresh.token, user: toPublicUser(user) };
  }
}

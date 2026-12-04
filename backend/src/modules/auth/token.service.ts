import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, lt, or } from 'drizzle-orm';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import type { AuthUser, Role } from '../../common/auth.decorators';
import { randomToken, sha256 } from '../../common/crypto';
import { ENV, Env } from '../../config/env';
import { InjectDb, type Db, type DbOrTx } from '../../db/database';
import { authTokens, refreshTokens } from '../../db/schema';

export const ACCESS_TTL_SECONDS = 15 * 60;
export const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ISSUER = 'mi-viejo-api';
const AUDIENCE = 'mi-viejo-web';

export type OneTimeType = 'invite' | 'reset' | 'verify';
export type RotateResult = { ok: true; userId: string; token: string } | { ok: false; reason: 'unknown' | 'expired' | 'reused' };

/** Emisión y verificación de tokens: acceso (JWT corto), renovación (opaco, rotado) y de un solo uso (invitación/recuperación). */
@Injectable()
export class TokenService {
  constructor(@Inject(ENV) private readonly env: Env, @InjectDb() private readonly db: Db) {}

  signAccess(user: AuthUser): string {
    return jwt.sign({ role: user.role }, this.env.JWT_SECRET, { algorithm: 'HS256', subject: user.id, expiresIn: ACCESS_TTL_SECONDS, issuer: ISSUER, audience: AUDIENCE });
  }

  /** Solo HS256, con emisor y audiencia fijos: rechaza `alg: none` y tokens de otros sistemas. */
  verifyAccess(token: string): AuthUser | null {
    try {
      const p = jwt.verify(token, this.env.JWT_SECRET, { algorithms: ['HS256'], issuer: ISSUER, audience: AUDIENCE }) as jwt.JwtPayload;
      const role = p['role'] as Role;
      if (typeof p.sub !== 'string' || !['member', 'guide', 'admin', 'fraterno'].includes(role)) return null;
      return { id: p.sub, role };
    } catch {
      return null;
    }
  }

  async issueRefresh(userId: string, userAgent: string, familyId: string = randomUUID(), tx: DbOrTx = this.db): Promise<{ id: string; token: string }> {
    const token = randomToken();
    const [row] = await tx.insert(refreshTokens).values({ userId, familyId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + REFRESH_TTL_MS), userAgent }).returning({ id: refreshTokens.id });
    return { id: row.id, token };
  }

  /**
   * Rotación: el token usado queda revocado y se emite uno nuevo de la misma familia.
   * El UPDATE condicionado (`revoked_at IS NULL`) hace que dos usos simultáneos no puedan ganar ambos.
   * Si llega un token ya rotado, alguien lo copió: se revoca toda la familia (las dos sesiones caen).
   */
  async rotate(token: string, userAgent: string): Promise<RotateResult> {
    const hash = sha256(token);
    return this.db.transaction(async (tx) => {
      const [current] = await tx
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.tokenHash, hash), isNull(refreshTokens.revokedAt)))
        .returning();
      if (!current) {
        const [old] = await tx.select({ familyId: refreshTokens.familyId }).from(refreshTokens).where(eq(refreshTokens.tokenHash, hash));
        if (!old) return { ok: false, reason: 'unknown' } as const;
        await tx.update(refreshTokens).set({ revokedAt: new Date() }).where(and(eq(refreshTokens.familyId, old.familyId), isNull(refreshTokens.revokedAt)));
        return { ok: false, reason: 'reused' } as const;
      }
      if (current.expiresAt < new Date()) return { ok: false, reason: 'expired' } as const;
      const next = await this.issueRefresh(current.userId, userAgent, current.familyId, tx);
      await tx.update(refreshTokens).set({ replacedBy: next.id }).where(eq(refreshTokens.id, current.id));
      return { ok: true, userId: current.userId, token: next.token } as const;
    });
  }

  async revokeFamilyOf(token: string): Promise<void> {
    const [row] = await this.db.select({ familyId: refreshTokens.familyId }).from(refreshTokens).where(eq(refreshTokens.tokenHash, sha256(token)));
    if (row) await this.db.update(refreshTokens).set({ revokedAt: new Date() }).where(and(eq(refreshTokens.familyId, row.familyId), isNull(refreshTokens.revokedAt)));
  }

  async revokeAllForUser(userId: string, tx: DbOrTx = this.db): Promise<void> {
    await tx.update(refreshTokens).set({ revokedAt: new Date() }).where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  }

  /** Crea un token de un solo uso e invalida los anteriores del mismo tipo para ese usuario. */
  async issueOneTime(userId: string, type: OneTimeType, ttlMs: number, tx: DbOrTx = this.db): Promise<string> {
    await tx.update(authTokens).set({ usedAt: new Date() }).where(and(eq(authTokens.userId, userId), eq(authTokens.type, type), isNull(authTokens.usedAt)));
    const token = randomToken();
    await tx.insert(authTokens).values({ userId, type, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttlMs) });
    return token;
  }

  /** Consume un token de un solo uso de forma atómica: solo una petición puede usarlo. */
  async consumeOneTime(token: string, type: OneTimeType, tx: DbOrTx): Promise<string | null> {
    const [row] = await tx
      .update(authTokens)
      .set({ usedAt: new Date() })
      .where(and(eq(authTokens.tokenHash, sha256(token)), eq(authTokens.type, type), isNull(authTokens.usedAt), gt(authTokens.expiresAt, new Date())))
      .returning({ userId: authTokens.userId });
    return row?.userId ?? null;
  }

  /** Limpieza periódica de tokens vencidos o revocados hace más de 7 días. */
  async purge(): Promise<void> {
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    await this.db.delete(refreshTokens).where(or(lt(refreshTokens.expiresAt, new Date()), lt(refreshTokens.revokedAt, weekAgo)));
    await this.db.delete(authTokens).where(or(lt(authTokens.expiresAt, weekAgo), lt(authTokens.usedAt, weekAgo)));
  }
}

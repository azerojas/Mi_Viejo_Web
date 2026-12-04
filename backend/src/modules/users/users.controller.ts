import { Body, Controller, Get, Injectable, Param, Patch, Query, Req } from '@nestjs/common';
import { and, count, desc, eq, ilike, or, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { AuthedRequest, AuthUser, CurrentUser, Roles } from '../../common/auth.decorators';
import { clientIp } from '../../common/client';
import { BadRequest, NotFound } from '../../common/errors';
import { line, page, paged, uuid } from '../../common/schemas';
import { ZodPipe } from '../../common/zod.pipe';
import { InjectDb, type Db } from '../../db/database';
import { users } from '../../db/schema';
import { AuditService } from '../audit/audit.service';
import { toPublicUser } from '../auth/auth.service';
import { TokenService } from '../auth/token.service';

const UserQuery = page.extend({ q: line(1, 80).optional(), role: z.enum(['member', 'guide', 'admin', 'fraterno']).optional(), status: z.enum(['invited', 'active', 'disabled', 'unverified']).optional() });
type UserQuery = z.infer<typeof UserQuery>;
const UpdateUserDto = z.strictObject({ role: z.enum(['member', 'guide', 'admin', 'fraterno']).optional(), status: z.enum(['active', 'disabled']).optional(), branch: line(2, 60).nullable().optional(), row: line(2, 40).nullable().optional() })
  .refine((v) => Object.keys(v).length > 0, 'Envía al menos un campo.');
type UpdateUserDto = z.infer<typeof UpdateUserDto>;

/** El texto de búsqueda se escapa: `%` y `_` no actúan como comodines inyectados. */
const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

@Injectable()
export class UsersService {
  constructor(@InjectDb() private readonly db: Db, private readonly tokens: TokenService, private readonly audit: AuditService) {}

  async list(q: UserQuery) {
    const filters: SQL[] = [];
    if (q.q) filters.push(or(ilike(users.fullName, like(q.q)), ilike(users.email, like(q.q)))!);
    if (q.role) filters.push(eq(users.role, q.role));
    if (q.status) filters.push(eq(users.status, q.status));
    const where = filters.length ? and(...filters) : undefined;
    const [rows, [{ total }]] = await Promise.all([
      this.db.select().from(users).where(where).orderBy(desc(users.createdAt)).limit(q.limit).offset((q.page - 1) * q.limit),
      this.db.select({ total: count() }).from(users).where(where),
    ]);
    return paged(rows.map((u) => ({ ...toPublicUser(u), lastLoginAt: u.lastLoginAt, createdAt: u.createdAt })), total, q);
  }

  /** Un administrador no puede quitarse el rol ni desactivarse a sí mismo (evita quedarse sin administradores por error). */
  async update(id: string, dto: UpdateUserDto, actor: AuthUser, ip: string) {
    if (id === actor.id && ((dto.role && dto.role !== 'admin') || dto.status === 'disabled')) throw BadRequest('self_lockout', 'No puedes quitarte el rol de administrador ni desactivar tu propia cuenta.');
    return this.db.transaction(async (tx) => {
      const [u] = await tx.update(users).set(dto).where(eq(users.id, id)).returning();
      if (!u) throw NotFound('Usuario');
      // Al desactivar o cambiar el rol se cierran sus sesiones: el cambio rige en minutos, no en 30 días.
      if (dto.status === 'disabled' || dto.role) await this.tokens.revokeAllForUser(id, tx);
      await this.audit.record({ actorId: actor.id, action: 'user.update', entity: 'user', entityId: id, meta: dto, ip }, tx);
      return toPublicUser(u);
    });
  }
}

@Roles('admin')
@Controller('admin/users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  list(@Query(new ZodPipe(UserQuery)) q: UserQuery) {
    return this.usersService.list(q);
  }

  @Patch(':id')
  update(@Param('id', new ZodPipe(uuid)) id: string, @Body(new ZodPipe(UpdateUserDto)) dto: UpdateUserDto, @CurrentUser() actor: AuthUser, @Req() req: AuthedRequest) {
    return this.usersService.update(id, dto, actor, clientIp(req));
  }
}

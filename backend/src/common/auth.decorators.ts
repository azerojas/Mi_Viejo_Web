import { ExecutionContext, SetMetadata, createParamDecorator } from '@nestjs/common';
import type { Request } from 'express';

export type Role = 'member' | 'guide' | 'admin' | 'fraterno';
export interface AuthUser { id: string; role: Role }
export type AuthedRequest = Request & { user?: AuthUser; id?: string };

export const IS_PUBLIC = 'isPublic';
export const ROLES = 'roles';

/** La ruta no requiere sesión. Por defecto todas la requieren (seguro por omisión). */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Roles con acceso. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AuthedRequest>().user!);

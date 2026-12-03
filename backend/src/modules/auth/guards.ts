import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthedRequest, IS_PUBLIC, ROLES, Role } from '../../common/auth.decorators';
import { Forbidden, Unauthorized } from '../../common/errors';
import { ENV, Env } from '../../config/env';
import { TokenService } from './token.service';

/** Guard global: toda ruta exige un JWT válido salvo las marcadas con @Public() (seguro por omisión). */
@Injectable()
export class JwtGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly tokens: TokenService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization;
    const user = header?.startsWith('Bearer ') ? this.tokens.verifyAccess(header.slice(7)) : null;
    if (user) req.user = user;
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()])) return true;
    if (!user) throw Unauthorized();
    return true;
  }
}

/** Guard global de roles: se evalúa después del de sesión (cadena de responsabilidad). */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES, [ctx.getHandler(), ctx.getClass()]);
    if (!roles?.length) return true;
    const user = ctx.switchToHttp().getRequest<AuthedRequest>().user;
    if (!user) throw Unauthorized();
    if (!roles.includes(user.role)) throw Forbidden();
    return true;
  }
}

/**
 * Defensa CSRF para las rutas que usan la cookie de renovación: exigen una cabecera propia (fuerza la verificación
 * previa de CORS en el navegador) y, si el navegador envía Origin, que sea uno permitido.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(@Inject(ENV) private readonly env: Env) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const origin = req.headers.origin;
    if (req.headers['x-requested-with'] !== 'mi-viejo' || (origin && !this.env.CORS_ORIGINS.includes(origin))) throw Forbidden('Solicitud no permitida.');
    return true;
  }
}

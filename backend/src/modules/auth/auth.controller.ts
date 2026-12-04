import { Body, Controller, Get, HttpCode, Inject, Patch, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Response } from 'express';
import { AuthedRequest, AuthUser, CurrentUser, Public } from '../../common/auth.decorators';
import { clientIp, userAgent } from '../../common/client';
import { Unauthorized } from '../../common/errors';
import { ZodPipe } from '../../common/zod.pipe';
import { ENV, Env } from '../../config/env';
import { ChangePasswordDto, ForgotDto, LoginDto, RegisterDto, TokenPasswordDto, UpdateProfileDto } from './auth.schemas';
import { AuthService, Session } from './auth.service';
import { CsrfGuard } from './guards';
import { REFRESH_TTL_MS } from './token.service';

export const REFRESH_COOKIE = 'mv_rt';
const MINUTE = 60_000;

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, @Inject(ENV) private readonly env: Env) {}

  /** Cookie solo para HTTP (JavaScript no puede leerla), segura y limitada a las rutas de /auth. */
  private get cookie(): CookieOptions {
    return { httpOnly: true, secure: this.env.COOKIE_SECURE, sameSite: this.env.COOKIE_SAMESITE, path: '/api/v1/auth', maxAge: REFRESH_TTL_MS };
  }

  /** El token de renovación va en la cookie; el cuerpo nunca lo incluye. */
  private respond(res: Response, s: Session) {
    res.cookie(REFRESH_COOKIE, s.refreshToken, this.cookie);
    res.setHeader('Cache-Control', 'no-store');
    return { accessToken: s.accessToken, expiresIn: s.expiresIn, user: s.user };
  }

  private ctx(req: AuthedRequest) {
    return { ip: clientIp(req), userAgent: userAgent(req) };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  @Post('login')
  @HttpCode(200)
  async login(@Body(new ZodPipe(LoginDto)) dto: LoginDto, @Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.login(dto.email, dto.password, this.ctx(req)));
  }

  @Public()
  @UseGuards(CsrfGuard)
  @Throttle({ default: { limit: 30, ttl: MINUTE } })
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    const token = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (!token) throw Unauthorized('Tu sesión venció. Vuelve a ingresar.');
    try {
      return this.respond(res, await this.auth.refresh(token, this.ctx(req)));
    } catch (err) {
      res.clearCookie(REFRESH_COOKIE, { ...this.cookie, maxAge: undefined });
      throw err;
    }
  }

  @Public()
  @UseGuards(CsrfGuard)
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE]);
    res.clearCookie(REFRESH_COOKIE, { ...this.cookie, maxAge: undefined });
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  @Throttle({ default: { limit: 20, ttl: 15 * MINUTE } })
  @Patch('me')
  updateMe(@Body(new ZodPipe(UpdateProfileDto)) dto: UpdateProfileDto, @CurrentUser() user: AuthUser, @Req() req: AuthedRequest) {
    return this.auth.updateProfile(user.id, dto, clientIp(req));
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 15 * MINUTE } })
  @Post('accept-invite')
  @HttpCode(200)
  async acceptInvite(@Body(new ZodPipe(TokenPasswordDto)) dto: TokenPasswordDto, @Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.acceptInvite(dto.token, dto.password, this.ctx(req)));
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 15 * MINUTE } })
  @Post('register')
  @HttpCode(202)
  async register(@Body(new ZodPipe(RegisterDto)) dto: RegisterDto, @Req() req: AuthedRequest) {
    await this.auth.register(dto, this.ctx(req));
    return { message: 'Te enviamos un correo para confirmar tu cuenta y crear tu contraseña.' };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 15 * MINUTE } })
  @Post('verify-email')
  @HttpCode(200)
  async verifyEmail(@Body(new ZodPipe(TokenPasswordDto)) dto: TokenPasswordDto, @Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.verifyEmail(dto.token, dto.password, this.ctx(req)));
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 15 * MINUTE } })
  @Post('forgot-password')
  @HttpCode(202)
  async forgot(@Body(new ZodPipe(ForgotDto)) dto: { email: string }, @Req() req: AuthedRequest) {
    await this.auth.forgotPassword(dto.email, this.ctx(req));
    return { message: 'Si el correo está registrado, te enviamos un enlace para restablecer la contraseña.' };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 15 * MINUTE } })
  @Post('reset-password')
  @HttpCode(204)
  async reset(@Body(new ZodPipe(TokenPasswordDto)) dto: TokenPasswordDto, @Req() req: AuthedRequest): Promise<void> {
    await this.auth.resetPassword(dto.token, dto.password, this.ctx(req));
  }

  @Throttle({ default: { limit: 5, ttl: 15 * MINUTE } })
  @Post('change-password')
  @HttpCode(200)
  async changePassword(@Body(new ZodPipe(ChangePasswordDto)) dto: { currentPassword: string; newPassword: string }, @CurrentUser() user: AuthUser, @Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.changePassword(user.id, dto.currentPassword, dto.newPassword, this.ctx(req)));
  }
}

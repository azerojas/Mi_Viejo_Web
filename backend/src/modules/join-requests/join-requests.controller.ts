import { Body, Controller, Get, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthedRequest, AuthUser, CurrentUser, Public, Roles } from '../../common/auth.decorators';
import { clientIp } from '../../common/client';
import { uuid } from '../../common/schemas';
import { ZodPipe } from '../../common/zod.pipe';
import { ApproveDto, JoinQuery, JoinRequestDto } from './join-requests.schemas';
import { JoinRequestsService } from './join-requests.service';

@Controller()
export class JoinRequestsController {
  constructor(private readonly join: JoinRequestsService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60 * 60_000 } })
  @Post('join-requests')
  @HttpCode(202)
  async submit(@Body(new ZodPipe(JoinRequestDto)) dto: JoinRequestDto, @Req() req: AuthedRequest) {
    await this.join.submit(dto, clientIp(req));
    return { message: 'Recibimos tu solicitud. Te contactaremos pronto.' };
  }

  @Roles('admin')
  @Get('admin/join-requests')
  list(@Query(new ZodPipe(JoinQuery)) q: JoinQuery) {
    return this.join.list(q);
  }

  @Roles('admin')
  @Post('admin/join-requests/:id/approve')
  approve(@Param('id', new ZodPipe(uuid)) id: string, @Body(new ZodPipe(ApproveDto)) dto: { role: 'member' | 'guide' }, @CurrentUser() user: AuthUser, @Req() req: AuthedRequest) {
    return this.join.approve(id, dto.role, user.id, clientIp(req));
  }

  @Roles('admin')
  @Post('admin/join-requests/:id/reject')
  @HttpCode(204)
  reject(@Param('id', new ZodPipe(uuid)) id: string, @CurrentUser() user: AuthUser, @Req() req: AuthedRequest) {
    return this.join.reject(id, user.id, clientIp(req));
  }
}

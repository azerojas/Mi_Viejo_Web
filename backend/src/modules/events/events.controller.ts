import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthedRequest, AuthUser, CurrentUser, Public, Roles } from '../../common/auth.decorators';
import { clientIp } from '../../common/client';
import { page, slug, uuid, type Page } from '../../common/schemas';
import { ZodPipe } from '../../common/zod.pipe';
import { CreateEventDto, EventQuery, UpdateEventDto } from './events.schemas';
import { EventsService } from './events.service';

@Controller()
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Public()
  @Get('events')
  list(@Query(new ZodPipe(EventQuery)) q: EventQuery, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'public, max-age=30');
    return this.events.list(q);
  }

  @Public()
  @Get('events/:slug')
  get(@Param('slug', new ZodPipe(slug)) s: string, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'public, max-age=30');
    return this.events.bySlug(s);
  }

  /** 201 si se creó la inscripción, 200 si ya existía (idempotente). */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('events/:slug/enrollments')
  async enroll(@Param('slug', new ZodPipe(slug)) s: string, @CurrentUser() user: AuthUser, @Res({ passthrough: true }) res: Response) {
    const r = await this.events.enroll(s, user.id);
    res.status(r.created ? 201 : 200);
    return { id: r.enrollment.id, status: r.enrollment.status, created: r.created, event: r.event };
  }

  @Delete('events/:slug/enrollments/me')
  @HttpCode(204)
  cancel(@Param('slug', new ZodPipe(slug)) s: string, @CurrentUser() user: AuthUser) {
    return this.events.cancel(s, user.id);
  }

  @Get('me/enrollments')
  mine(@CurrentUser() user: AuthUser) {
    return this.events.myEnrollments(user.id);
  }
}

@Roles('admin')
@Controller('admin/events')
export class AdminEventsController {
  constructor(private readonly events: EventsService) {}

  @Get()
  list(@Query(new ZodPipe(page)) p: Page) {
    return this.events.adminList(p);
  }

  @Post()
  create(@Body(new ZodPipe(CreateEventDto)) dto: CreateEventDto, @CurrentUser() user: AuthUser, @Req() req: AuthedRequest) {
    return this.events.create(dto, user.id, clientIp(req));
  }

  @Patch(':id')
  update(@Param('id', new ZodPipe(uuid)) id: string, @Body(new ZodPipe(UpdateEventDto)) dto: UpdateEventDto, @CurrentUser() user: AuthUser, @Req() req: AuthedRequest) {
    return this.events.update(id, dto, user.id, clientIp(req));
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', new ZodPipe(uuid)) id: string, @CurrentUser() user: AuthUser, @Req() req: AuthedRequest) {
    return this.events.remove(id, user.id, clientIp(req));
  }

  /** Lista de inscritos con datos de contacto: solo administradores. */
  @Get(':id/enrollments')
  enrollments(@Param('id', new ZodPipe(uuid)) id: string, @Query(new ZodPipe(page)) p: Page) {
    return this.events.enrollmentsOf(id, p);
  }
}

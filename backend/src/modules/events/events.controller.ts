import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthedRequest, AuthUser, CurrentUser, Public, Roles } from '../../common/auth.decorators';
import { clientIp } from '../../common/client';
import { page, slug, uuid, type Page } from '../../common/schemas';
import { ZodPipe } from '../../common/zod.pipe';
import { CreateEventDto, EventQuery, SimulatedOutcome, UpdateEventDto } from './events.schemas';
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
    const e = r.enrollment;
    return {
      id: e.id, status: e.status, code: e.status === 'confirmed' ? e.code : null, created: r.created, event: r.event,
      amountCents: e.amountCents, currency: e.currency, expiresAt: e.status === 'pending' ? e.expiresAt : null,
    };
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

  @Get('me/enrollments/:id')
  one(@Param('id', new ZodPipe(uuid)) id: string, @CurrentUser() user: AuthUser) {
    return this.events.enrollmentFor(user.id, id);
  }

  /** Inscripción con costo: abre el pago con el proveedor configurado. */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('me/enrollments/:id/pay')
  @HttpCode(200)
  pay(@Param('id', new ZodPipe(uuid)) id: string, @CurrentUser() user: AuthUser) {
    return this.events.startPayment(user.id, id);
  }

  /** Pasarela de prueba. Con un proveedor real responde 404 y la confirmación llega por su webhook firmado. */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('me/enrollments/:id/simulated-confirm')
  @HttpCode(200)
  simulated(@Param('id', new ZodPipe(uuid)) id: string, @Body(new ZodPipe(SimulatedOutcome)) dto: SimulatedOutcome, @CurrentUser() user: AuthUser) {
    return this.events.simulatedConfirm(user.id, id, dto.outcome);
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

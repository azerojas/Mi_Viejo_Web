import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser, Public } from '../../common/auth.decorators';
import { slug, uuid } from '../../common/schemas';
import { ZodPipe } from '../../common/zod.pipe';
import { CreateOrderDto, IdempotencyKey, SimulatedConfirmDto } from './shop.schemas';
import { ShopService } from './shop.service';

/** Ver entradas y precios es público; reservar, pagar y ver lo comprado exige cuenta (y cada quien ve solo lo suyo). */
@Controller()
export class ShopController {
  constructor(private readonly shop: ShopService) {}

  @Public()
  @Get('shop/events')
  onSale() {
    return this.shop.onSale();
  }

  @Public()
  @Get('events/:slug/tickets')
  ticketTypes(@Param('slug', new ZodPipe(slug)) s: string) {
    return this.shop.ticketTypesFor(s);
  }

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('orders')
  create(@Body(new ZodPipe(CreateOrderDto)) dto: CreateOrderDto, @Headers('idempotency-key') key: string | undefined, @CurrentUser() user: AuthUser) {
    return this.shop.createOrder(user.id, dto, IdempotencyKey.parse(key));
  }

  @Get('orders/:id')
  get(@Param('id', new ZodPipe(uuid)) id: string, @CurrentUser() user: AuthUser) {
    return this.shop.orderFor(user.id, id);
  }

  @Delete('orders/:id')
  @HttpCode(204)
  cancel(@Param('id', new ZodPipe(uuid)) id: string, @CurrentUser() user: AuthUser) {
    return this.shop.cancel(user.id, id);
  }

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('orders/:id/pay')
  @HttpCode(200)
  pay(@Param('id', new ZodPipe(uuid)) id: string, @CurrentUser() user: AuthUser) {
    return this.shop.startPayment(user.id, id);
  }

  /** Pasarela de prueba. Con un proveedor real esta ruta responde 404 y la confirmación llega por su webhook firmado. */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('payments/simulated/confirm')
  @HttpCode(200)
  simulated(@Body(new ZodPipe(SimulatedConfirmDto)) dto: SimulatedConfirmDto, @CurrentUser() user: AuthUser) {
    return this.shop.simulatedConfirm(user.id, dto.orderId, dto.outcome);
  }

  @Get('me/orders')
  myOrders(@CurrentUser() user: AuthUser) {
    return this.shop.myOrders(user.id);
  }

  @Get('me/tickets')
  myTickets(@CurrentUser() user: AuthUser) {
    return this.shop.myTickets(user.id);
  }
}

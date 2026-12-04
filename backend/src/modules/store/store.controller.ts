import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser, Public } from '../../common/auth.decorators';
import { slug, uuid } from '../../common/schemas';
import { ZodPipe } from '../../common/zod.pipe';
import { IdempotencyKey } from '../shop/shop.schemas';
import { CreateStoreOrderDto, StoreSimulatedConfirmDto } from './store.schemas';
import { StoreService } from './store.service';

/** Tienda de ropa y accesorios. Ver el catálogo es público; pedir y pagar exige cuenta, y cada quien ve solo lo suyo. */
@Controller('store')
export class StoreController {
  constructor(private readonly store: StoreService) {}

  @Public()
  @Get('products')
  catalog() {
    return this.store.catalog();
  }

  @Public()
  @Get('products/:slug')
  product(@Param('slug', new ZodPipe(slug)) s: string) {
    return this.store.product(s);
  }

  @Public()
  @Get('delivery')
  delivery() {
    return this.store.delivery();
  }

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('orders')
  create(@Body(new ZodPipe(CreateStoreOrderDto)) dto: CreateStoreOrderDto, @Headers('idempotency-key') key: string | undefined, @CurrentUser() user: AuthUser) {
    return this.store.createOrder(user.id, dto, IdempotencyKey.parse(key));
  }

  @Get('orders')
  mine(@CurrentUser() user: AuthUser) {
    return this.store.myOrders(user.id);
  }

  @Get('orders/:id')
  get(@Param('id', new ZodPipe(uuid)) id: string, @CurrentUser() user: AuthUser) {
    return this.store.orderFor(user.id, id);
  }

  @Delete('orders/:id')
  @HttpCode(204)
  cancel(@Param('id', new ZodPipe(uuid)) id: string, @CurrentUser() user: AuthUser) {
    return this.store.cancel(user.id, id);
  }

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('orders/:id/pay')
  @HttpCode(200)
  pay(@Param('id', new ZodPipe(uuid)) id: string, @CurrentUser() user: AuthUser) {
    return this.store.startPayment(user.id, id);
  }

  /** Pasarela de prueba (con un proveedor real responde 404 y la confirmación llega por webhook). */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('payments/simulated/confirm')
  @HttpCode(200)
  simulated(@Body(new ZodPipe(StoreSimulatedConfirmDto)) dto: { orderId: string; outcome: 'approved' | 'rejected' }, @CurrentUser() user: AuthUser) {
    return this.store.simulatedConfirm(user.id, dto.orderId, dto.outcome);
  }
}

import { Module } from '@nestjs/common';
import { PAYMENT_PROVIDER, SimulatedPaymentProvider } from './payments';
import { ShopController } from './shop.controller';
import { ShopService } from './shop.service';

/** Venta de entradas. El proveedor de pago se elige aquí (PAYMENT_PROVIDER); hoy solo existe el simulado. */
@Module({
  controllers: [ShopController],
  providers: [ShopService, { provide: PAYMENT_PROVIDER, useClass: SimulatedPaymentProvider }],
  exports: [ShopService, PAYMENT_PROVIDER],
})
export class ShopModule {}

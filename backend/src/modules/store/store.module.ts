import { Module } from '@nestjs/common';
import { ShopModule } from '../shop/shop.module';
import { StoreController } from './store.controller';
import { StoreService } from './store.service';

/** Tienda de ropa y accesorios. Usa el mismo proveedor de pagos que la venta de entradas (lo exporta ShopModule). */
@Module({
  imports: [ShopModule],
  controllers: [StoreController],
  providers: [StoreService],
  exports: [StoreService],
})
export class StoreModule {}

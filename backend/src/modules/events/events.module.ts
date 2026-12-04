import { Module } from '@nestjs/common';
import { ShopModule } from '../shop/shop.module';
import { AdminEventsController, EventsController } from './events.controller';
import { EventsService } from './events.service';

/** Usa el mismo proveedor de pago que las entradas (ShopModule) para cobrar las inscripciones con costo. */
@Module({ imports: [ShopModule], controllers: [EventsController, AdminEventsController], providers: [EventsService] })
export class EventsModule {}

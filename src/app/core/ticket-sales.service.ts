import { Injectable, inject, signal } from '@angular/core';
import { feeLabel } from './money';
import { EventItem } from './models';
import { SessionService, ShopEvent, bs } from './session.service';

/** Qué ofrece cada evento: entradas a la venta (con su precio desde), agotadas, o inscripción (gratuita o con costo, en `fee`). */
export type EventOffer = { kind: 'tickets'; from: string; onSale: boolean; low: number | null } | { kind: 'enroll'; fee: string };

/**
 * Venta de entradas por evento, para que la agenda muestre «Comprar entrada» donde corresponde.
 * Se pide una sola vez a la API; sin API (o si falla) todos los eventos quedan con inscripción, como antes.
 */
@Injectable({ providedIn: 'root' })
export class TicketSalesService {
  private readonly session = inject(SessionService);
  private readonly sales = signal<Map<string, ShopEvent>>(new Map());
  private loaded = false;

  /** Oferta de un evento (lee la señal: las tarjetas se actualizan al llegar los datos). */
  offer(e: EventItem): EventOffer {
    this.load();
    const s = this.sales().get(e.id);
    if (!s) return { kind: 'enroll', fee: feeLabel(e) };
    return { kind: 'tickets', from: bs(s.fromCents), onSale: s.onSale, low: s.onSale && s.available <= 20 ? s.available : null };
  }

  private load(): void {
    if (this.loaded || !this.session.enabled) return;
    this.loaded = true;
    this.session.shopEvents().then(
      ({ events }) => this.sales.set(new Map(events.map((e) => [e.event.slug, e]))),
      () => undefined, // sin datos: se ofrece la inscripción
    );
  }
}

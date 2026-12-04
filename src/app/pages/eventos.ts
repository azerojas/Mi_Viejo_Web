import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { img } from '../core/config';
import { ContentService } from '../core/content.service';
import { eventDate } from '../core/dates';
import { SessionService, bs } from '../core/session.service';
import { EventBoardComponent } from '../features/events/event-board.component';
import { IconComponent } from '../shared/icon.component';
import { JoinCtaComponent } from '../shared/join-cta.component';
import { PageHeroComponent } from '../shared/page-hero.component';
import { MessagePage } from './mensaje';
import { feeLabel } from '../core/money';

@Component({
  selector: 'app-eventos',
  imports: [PageHeroComponent, EventBoardComponent, JoinCtaComponent, IconComponent, RouterLink],
  styles: `
    .buy-steps-head { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 1rem; margin-top: clamp(3rem, 7vw, 5rem); }
    .buy-steps-head h2 { font-size: clamp(1.8rem, 3.6vw, 2.6rem); line-height: .95; text-transform: uppercase; }
    .buy-steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; margin-top: 1.25rem; counter-reset: step; }
    .buy-steps li { display: flex; align-items: start; gap: .9rem; border-top: 1px solid var(--line); padding-top: 1.1rem; counter-increment: step; }
    .buy-steps .icon { width: 1.4rem; height: 1.4rem; flex: none; color: var(--brand); }
    .buy-steps div { display: grid; gap: .3rem; }
    .buy-steps strong { font: 700 1.2rem/1 var(--font-heading); text-transform: uppercase; }
    .buy-steps strong::before { color: var(--brand); content: counter(step) '. '; }
    .buy-steps span { color: var(--text-soft); font-size: .88rem; line-height: 1.5; }
    @media (max-width: 760px) { .buy-steps { grid-template-columns: minmax(0, 1fr); } }
  `,
  template: `
    <app-page-hero kicker="Agenda y corsos" title="Nuestra" accent="agenda" subtitle="Nuestra agenda, nuestro recorrido. Compra aquí la entrada de cada evento." />
    <section class="section" aria-labelledby="agenda-title">
      <div class="container">
        <h2 id="agenda-title" class="sr-only">Próximas fechas</h2>
        <app-event-board [events]="events()" />

        @if (session.enabled) {
          <div class="buy-steps-head">
            <h2>Cómo comprar tu entrada</h2>
            @if (session.user()) { <a class="text-link" routerLink="/mis-compras/">Mis compras <app-icon name="arrow-right" /></a> }
          </div>
          <ol class="buy-steps">
            <li><app-icon name="ticket" /><div><strong>Elige</strong><span>El evento y cuántas entradas quieres. Te las guardamos unos minutos mientras pagas.</span></div></li>
            <li><app-icon name="shield" /><div><strong>Paga en línea</strong><span>Con tu cuenta de fraterno. Si no tienes una, la creas en un minuto.</span></div></li>
            <li><app-icon name="download" /><div><strong>Guarda tu QR</strong><span>Se guarda solo como imagen en tu celular y queda en «Mis compras». Cada código vale una sola vez.</span></div></li>
          </ol>
        }
      </div>
    </section>
    <app-join-cta />
  `,
})
export class EventosPage {
  readonly events = inject(ContentService).upcomingEvents;
  readonly session = inject(SessionService);
}

/** Detalle de evento como venta de entradas: afiche y una entrada con los datos, la descripción y el talón. */
@Component({
  selector: 'app-evento',
  imports: [IconComponent, RouterLink, MessagePage],
  styleUrl: './evento.css',
  template: `
    @if (event(); as e) {
      @let d = date();
      <article class="evt" [class.evt-plain]="!e.image">
        <!-- Luz ambiente: el propio afiche, muy desenfocado, detrás de la entrada -->
        <div class="evt-ambient" aria-hidden="true">
          @if (e.image) { <img [src]="img(e.image)" alt="" /> }
        </div>
        <div class="container evt-grid">
          @if (e.image) {
            <figure class="evt-poster"><img [src]="img(e.image)" [alt]="'Afiche: ' + e.title" fetchpriority="high" /></figure>
          }
          <section class="evt-ticket" aria-labelledby="evt-title">
            <div class="evt-main">
              @if (e.category) { <p class="evt-cat">{{ e.category }}</p> }
              <h1 id="evt-title">{{ e.title }}</h1>
              <ul class="evt-facts">
                <li><app-icon name="calendar" />{{ d.label }}@if (e.time) { · {{ e.time }} }</li>
                <li><app-icon name="pin" />{{ e.place }}</li>
              </ul>
              <p class="evt-desc">{{ e.description }}</p>
            </div>
            <div class="evt-stub">
              @if (d.confirmed) {
                <p class="evt-date" aria-hidden="true"><span class="evt-day">{{ d.day }}</span><span class="evt-month">{{ d.month }}<em>{{ d.weekday }}</em></span></p>
              }
              <div class="evt-stub-actions">
                @if (from(); as price) {
                  <p class="evt-price"><span>Desde</span><strong>{{ price }}</strong></p>
                  <a class="button button-primary" [routerLink]="'/eventos/' + e.id + '/entradas/'"><app-icon name="ticket" /> Comprar entradas</a>
                } @else {
                  <p class="evt-price"><span>Inscripción</span><strong>{{ fee() || 'Gratuita' }}</strong></p>
                  <a class="button button-primary" routerLink="/ingresar/" [queryParams]="{ evento: e.id }"><app-icon name="ticket" /> Inscribirme</a>
                }
              </div>
            </div>
          </section>
        </div>

        @let m = map();
        <section class="container evt-map" aria-labelledby="evt-map-title">
          <div class="evt-map-copy">
            <p class="evt-cat">Cómo llegar</p>
            <h2 id="evt-map-title">{{ e.place }}</h2>
            @if (e.address) { <p class="evt-map-address"><app-icon name="pin" />{{ e.address }}</p> }
            <a class="button button-ghost" [href]="m.link" target="_blank" rel="noopener">Abrir en Google Maps <app-icon name="arrow-up-right" /></a>
          </div>
          <div class="evt-map-frame">
            <iframe [src]="m.embed" [title]="'Mapa: ' + e.place" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
          </div>
        </section>
      </article>
    } @else {
      <app-message code="404" title="Evento no encontrado" text="Puede que el evento haya cambiado o ya no esté publicado." />
    }
  `,
})
export class EventoPage {
  readonly id = input('');
  readonly img = img;
  private readonly site = inject(ContentService);
  readonly event = computed(() => this.site.event(this.id()));
  readonly date = computed(() => eventDate({ date: this.event()?.date ?? '' }));
  /** Costo de la inscripción ('' = gratuita). */
  readonly fee = computed(() => feeLabel(this.event()));
  private readonly session = inject(SessionService);
  /** Precio más bajo si el evento vende entradas (con la API activa); si no, se ofrece la inscripción. */
  readonly from = signal('');

  constructor() {
    effect(() => {
      const id = this.id();
      this.from.set('');
      if (!id || !this.session.enabled) return;
      void this.session.catalog(id).then((c) => {
        const prices = c.types.filter((t) => t.salesOpen).map((t) => t.priceCents);
        if (prices.length && id === this.id()) this.from.set(bs(Math.min(...prices)));
      }, () => undefined);
    });
  }
  private readonly sanitizer = inject(DomSanitizer);
  /** Mapa de Google por dirección exacta (o por el lugar), sin clave de API. */
  readonly map = computed(() => {
    const e = this.event();
    const place = e?.address || e?.place || '';
    const query = encodeURIComponent(/bolivia/i.test(place) ? place : `${place}, Bolivia`);
    return {
      embed: this.sanitizer.bypassSecurityTrustResourceUrl(`https://www.google.com/maps?q=${query}&z=16&output=embed`),
      link: `https://www.google.com/maps/search/?api=1&query=${query}`,
    };
  });
}

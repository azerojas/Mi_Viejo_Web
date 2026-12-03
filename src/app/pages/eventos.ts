import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { img, whatsappLink } from '../core/config';
import { ContentService } from '../core/content.service';
import { eventDate } from '../core/dates';
import { EventBoardComponent } from '../features/events/event-board.component';
import { IconComponent } from '../shared/icon.component';
import { JoinCtaComponent } from '../shared/join-cta.component';
import { PageHeroComponent } from '../shared/page-hero.component';
import { MessagePage } from './mensaje';

@Component({
  selector: 'app-eventos',
  imports: [PageHeroComponent, EventBoardComponent, JoinCtaComponent],
  template: `
    <app-page-hero kicker="Agenda y corsos" title="Nuestra" accent="agenda" subtitle="Nuestra agenda, nuestro recorrido." />
    <section class="section" aria-labelledby="agenda-title">
      <div class="container">
        <h2 id="agenda-title" class="sr-only">Próximas fechas</h2>
        <app-event-board [events]="events()" />
      </div>
    </section>
    <app-join-cta />
  `,
})
export class EventosPage {
  readonly events = inject(ContentService).upcomingEvents;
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
                <a class="button button-wa" [href]="ask()" target="_blank" rel="noopener" [attr.aria-label]="'Preguntar por WhatsApp sobre ' + e.title"><app-icon name="whatsapp" /> Preguntar</a>
                <a class="button button-primary" routerLink="/ingresar/" [queryParams]="{ evento: e.id }"><app-icon name="ticket" /> Inscribirme</a>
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
  /** WhatsApp con el evento ya nombrado en el mensaje. */
  readonly ask = computed(() => whatsappLink(`Hola, Mi Viejo. Tengo una consulta sobre «${this.event()?.title ?? ''}»:`));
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

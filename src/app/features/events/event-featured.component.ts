import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { img } from '../../core/config';
import { eventDate } from '../../core/dates';
import { EventItem } from '../../core/models';
import { IconComponent } from '../../shared/icon.component';
import { RevealDirective } from '../../shared/reveal.directive';

/** Evento destacado: banner con entrada (ticket) desprendible. */
@Component({
  selector: 'app-event-featured',
  imports: [IconComponent, RouterLink, RevealDirective],
  styleUrl: './events.css',
  template: `
    @let e = event();
    @let d = date();
    <article class="evhero" reveal>
      <img class="evhero-backdrop" [src]="image()" alt="" aria-hidden="true" />
      <div class="evhero-main">
        <a class="evhero-poster" [routerLink]="link()" tabindex="-1" aria-hidden="true">
          <img [src]="image()" alt="" />
          <span class="evhero-ribbon">Destacado</span>
        </a>
        <div class="evhero-info">
          <div class="evhero-chips">
            @if (e.category) { <span class="chip">{{ e.category }}</span> }
            <span class="chip chip-live"><span class="status-dot" aria-hidden="true"></span>Inscripción abierta</span>
          </div>
          <h3><a [routerLink]="link()">{{ e.title }}</a></h3>
          <p class="evhero-desc">{{ e.description }}</p>
          <ul class="evcard-info evhero-facts">
            <li><app-icon name="calendar" />{{ d.label }}@if (e.time) { · {{ e.time }} }</li>
            <li><app-icon name="pin" />{{ e.place }}</li>
          </ul>
          <div class="actions">
            <a class="button button-primary" routerLink="/unete/"><app-icon name="ticket" /> Inscríbete ahora</a>
            <a class="button button-ghost" [routerLink]="link()">Ver detalles</a>
          </div>
        </div>
      </div>
      <a class="evhero-stub" [routerLink]="link()" [attr.aria-label]="'Ver detalles de ' + e.title">
        <span class="evhero-stub-label">Pase · Mi Viejo</span>
        @if (d.confirmed) {
          <span class="evhero-stub-day">{{ d.day }}</span>
          <span class="evhero-stub-month">{{ d.month }}</span>
          <span class="evhero-stub-week">{{ d.weekday }}</span>
        } @else {
          <span class="evhero-stub-tbd">Fecha<em>por confirmar</em></span>
        }
        <span class="evhero-barcode" aria-hidden="true"></span>
      </a>
    </article>
  `,
})
export class EventFeaturedComponent {
  readonly event = input.required<EventItem>();
  readonly image = computed(() => img(this.event().image));
  readonly date = computed(() => eventDate(this.event()));
  readonly link = computed(() => `/eventos/${this.event().id}/`);
}

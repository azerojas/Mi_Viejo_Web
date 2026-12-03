import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { img } from '../../core/config';
import { eventDate } from '../../core/dates';
import { EventItem } from '../../core/models';
import { IconComponent } from '../../shared/icon.component';
import { RevealDirective } from '../../shared/reveal.directive';
import { PosterFitDirective } from '../../shared/poster-fit.directive';

/** Tarjeta de evento al estilo de una boletería digital. */
@Component({
  selector: 'app-event-card',
  imports: [IconComponent, RouterLink, RevealDirective, PosterFitDirective],
  styleUrl: './events.css',
  template: `
    @let e = event();
    @let d = date();
    <article class="evcard" reveal>
      <a class="evcard-media" [class.evcard-media-plain]="!image()" [routerLink]="link()" tabindex="-1" aria-hidden="true">
        @if (image(); as src) { <img [src]="src" alt="" loading="lazy" posterFit /> }
        @if (e.category) { <span class="evcard-tag">{{ e.category }}</span> }
        @if (d.confirmed) { <span class="evcard-date"><strong>{{ d.day }}</strong><span>{{ d.month }}</span></span> }
      </a>
      <div class="evcard-perf" aria-hidden="true"></div>
      <div class="evcard-body">
        <h3><a [routerLink]="link()">{{ e.title }}</a></h3>
        <ul class="evcard-info">
          <li><app-icon name="calendar" />{{ d.label }}@if (e.time) { · {{ e.time }} }</li>
          <li><app-icon name="pin" />{{ e.place }}</li>
        </ul>
        <div class="evcard-foot">
          <span class="evcard-status"><span class="status-dot" aria-hidden="true"></span>Inscripción abierta</span>
          <a class="button button-primary evcard-cta" routerLink="/ingresar/" [queryParams]="{ evento: e.id }">Inscríbete</a>
        </div>
      </div>
    </article>
  `,
})
export class EventCardComponent {
  readonly event = input.required<EventItem>();
  readonly image = computed(() => { const name = this.event().image; return name ? img(name) : ''; });
  readonly date = computed(() => eventDate(this.event()));
  readonly link = computed(() => `/eventos/${this.event().id}/`);
}

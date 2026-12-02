import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { img } from '../../core/config';
import { eventDate } from '../../core/dates';
import { EventItem } from '../../core/models';
import { IconComponent } from '../../shared/icon.component';
import { RevealDirective } from '../../shared/reveal.directive';

/** Tarjeta de evento al estilo de una boletería digital. */
@Component({
  selector: 'app-event-card',
  imports: [IconComponent, RouterLink, RevealDirective],
  styleUrl: './events.css',
  template: `
    @let e = event();
    @let d = date();
    <article class="evcard" reveal>
      <a class="evcard-media" [routerLink]="link()" tabindex="-1" aria-hidden="true">
        <img [src]="image()" alt="" loading="lazy" />
        @if (e.category) { <span class="evcard-tag">{{ e.category }}</span> }
        @if (d.confirmed) { <span class="evcard-date"><strong>{{ d.day }}</strong><span>{{ d.month }}</span></span> }
        @else { <span class="evcard-date tbd"><span>Por confirmar</span></span> }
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
          <a class="button button-primary evcard-cta" routerLink="/unete/">Inscríbete</a>
        </div>
      </div>
    </article>
  `,
})
export class EventCardComponent {
  readonly event = input.required<EventItem>();
  readonly image = computed(() => img(this.event().image));
  readonly date = computed(() => eventDate(this.event()));
  readonly link = computed(() => `/eventos/${this.event().id}/`);
}

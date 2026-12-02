import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { img } from '../core/config';
import { ContentService } from '../core/content.service';
import { dateLabel } from '../core/dates';
import { EventBoardComponent } from '../features/events/event-board.component';
import { IconComponent } from '../shared/icon.component';
import { JoinCtaComponent } from '../shared/join-cta.component';
import { PageHeroComponent } from '../shared/page-hero.component';
import { MessagePage } from './mensaje';

@Component({
  selector: 'app-eventos',
  imports: [PageHeroComponent, EventBoardComponent, JoinCtaComponent],
  template: `
    <app-page-hero title="Nuestra" accent="agenda" subtitle="Nuestra agenda, nuestro recorrido." image="agenda-corso.jpg" />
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

@Component({
  selector: 'app-evento',
  imports: [IconComponent, RouterLink, MessagePage],
  template: `
    @if (event(); as e) {
      <article class="detail">
        <div class="detail-media"><img [src]="img(e.image)" [alt]="e.title + ' en ' + e.place" /></div>
        <div class="container detail-body">
          <a class="text-link back-link" routerLink="/eventos/"><app-icon name="arrow-left" /> Volver a eventos</a>
          <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>{{ label() }}</p>
          <h1>{{ e.title }}</h1>
          <dl class="facts">
            <div><dt>Fecha</dt><dd>{{ label() }}</dd></div>
            <div><dt>Lugar</dt><dd>{{ e.place }}</dd></div>
            <div><dt>Inscripción</dt><dd><span class="status-dot" aria-hidden="true"></span>Abierta</dd></div>
          </dl>
          <p class="lead">{{ e.description }}</p>
          <div class="actions"><a class="button button-primary" routerLink="/unete/">Inscribirme <app-icon name="arrow-right" /></a></div>
        </div>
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
  readonly label = computed(() => dateLabel(this.event()?.date ?? ''));
}

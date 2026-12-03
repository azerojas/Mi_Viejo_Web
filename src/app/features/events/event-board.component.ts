import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../shared/icon.component';
import { EventItem } from '../../core/models';
import { EventCardComponent } from './event-card.component';
import { EventFeaturedComponent } from './event-featured.component';

/** Cartelera: el próximo evento destacado y el resto en cuadrícula (o solo el próximo, con enlace a la cartelera). */
@Component({
  selector: 'app-event-board',
  styleUrl: './event-board.css',
  imports: [EventCardComponent, EventFeaturedComponent, IconComponent, RouterLink],
  template: `
    @let list = events();
    @if (list[0]; as first) {
      <app-event-featured [event]="first" />
      @if (nextOnly()) {
        <p class="evboard-more"><a class="text-link" routerLink="/eventos/">Ver todos los eventos <app-icon name="arrow-right" /></a></p>
      } @else if (list.length > 1) {
        <h3 class="evboard-title">Más fechas</h3>
        <div class="evboard-grid">
          @for (e of list.slice(1); track e.id) { <app-event-card [event]="e" /> }
        </div>
      }
    } @else {
      <div class="empty"><h3>Estamos preparando nuevas fechas</h3><p>Anunciaremos los próximos eventos cuando estén confirmados.</p></div>
    }
  `,
})
export class EventBoardComponent {
  readonly events = input.required<EventItem[]>();
  /** Solo el próximo evento (portada). */
  readonly nextOnly = input(false);
}

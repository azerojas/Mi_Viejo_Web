import { Component, input } from '@angular/core';
import { EventItem } from '../../core/models';
import { EventCardComponent } from './event-card.component';
import { EventFeaturedComponent } from './event-featured.component';

/** Cartelera: el próximo evento destacado y el resto en cuadrícula. */
@Component({
  selector: 'app-event-board',
  styleUrl: './event-board.css',
  imports: [EventCardComponent, EventFeaturedComponent],
  template: `
    @let list = events();
    @if (list[0]; as first) {
      <app-event-featured [event]="first" />
      @if (list.length > 1) {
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
}

import { Component, inject } from '@angular/core';
import { ContentService } from '../core/content.service';
import { HistoryTimelineComponent } from '../features/timeline/history-timeline.component';
import { JoinCtaComponent } from '../shared/join-cta.component';
import { PageHeroComponent } from '../shared/page-hero.component';

@Component({
  selector: 'app-historia',
  imports: [HistoryTimelineComponent, PageHeroComponent, JoinCtaComponent],
  template: `
    <app-page-hero title="Nuestra" accent="historia" subtitle="Un legado que sigue danzando." image="about-founder.jpg" />
    <section class="section" aria-labelledby="timeline-title">
      <div class="container">
        <h2 id="timeline-title" class="sr-only">Línea de tiempo</h2>
        <app-history-timeline [items]="history" />
      </div>
    </section>
    <app-join-cta />
  `,
})
export class HistoriaPage {
  readonly history = inject(ContentService).content().historia;
}

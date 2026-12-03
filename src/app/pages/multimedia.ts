import { Component, inject } from '@angular/core';
import { ContentService } from '../core/content.service';
import { JoinCtaComponent } from '../shared/join-cta.component';
import { PageHeroComponent } from '../shared/page-hero.component';
import { VideoCardComponent } from '../shared/video-card.component';

@Component({
  selector: 'app-multimedia',
  imports: [JoinCtaComponent, PageHeroComponent, VideoCardComponent],
  template: `
    <app-page-hero kicker="Presentaciones en video" title="Mi Viejo en" accent="video" subtitle="Videos y momentos inolvidables." />
    <section class="section">
      <div class="container">
        @if (!videos.length) {
          <div class="empty"><h2>Pronto, nuestros videos</h2><p>Estamos preparando los videos de nuestras presentaciones. Vuelve pronto para verlos.</p></div>
        }
        <div class="grid grid-2">
          @for (video of videos; track video.id) { <app-video-card [videoId]="video.id" [title]="video.title" [kicker]="video.kicker" /> }
        </div>
      </div>
    </section>
    <app-join-cta />
  `,
})
export class MultimediaPage {
  readonly videos = inject(ContentService).content().videos;
}

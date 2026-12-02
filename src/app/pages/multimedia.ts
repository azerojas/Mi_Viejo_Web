import { Component, inject } from '@angular/core';
import { ContentService } from '../core/content.service';
import { PageHeroComponent } from '../shared/page-hero.component';
import { VideoCardComponent } from '../shared/video-card.component';

@Component({
  selector: 'app-multimedia',
  imports: [PageHeroComponent, VideoCardComponent],
  template: `
    <app-page-hero title="Mi Viejo en" accent="video" subtitle="Videos y momentos inolvidables." image="about-row-cholitas.jpg" />
    <section class="section">
      <div class="container">
        <div class="grid grid-2">
          @for (video of videos; track video.id) { <app-video-card [videoId]="video.id" [title]="video.title" [kicker]="video.kicker" /> }
        </div>
      </div>
    </section>
  `,
})
export class MultimediaPage {
  readonly videos = inject(ContentService).content().videos;
}

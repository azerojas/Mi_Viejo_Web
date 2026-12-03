import { Component, inject } from '@angular/core';
import { img } from '../core/config';
import { ContentService } from '../core/content.service';
import { JoinCtaComponent } from '../shared/join-cta.component';
import { PageHeroComponent } from '../shared/page-hero.component';
import { RevealDirective } from '../shared/reveal.directive';

@Component({
  selector: 'app-indumentaria',
  imports: [JoinCtaComponent, PageHeroComponent, RevealDirective],
  template: `
    <app-page-hero kicker="El traje caporal" title="Nuestra" accent="indumentaria" subtitle="Tradición en cada detalle." />
    <section class="section">
      <div class="container">
        <div class="grid grid-2">
          @for (piece of garments; track piece.name) {
            <article class="card" reveal>
              @if (piece.image) { <div class="card-media card-media-tall"><img [src]="img(piece.image)" [alt]="'Traje de caporales: ' + piece.name" loading="lazy" /></div> }
              <div class="card-body" [class.card-pad]="!piece.image"><h2 class="card-title">{{ piece.name }}</h2><p>{{ piece.description }}</p></div>
            </article>
          }
        </div>
      </div>
    </section>
    <app-join-cta />
  `,
})
export class IndumentariaPage {
  readonly garments = inject(ContentService).content().indumentaria;
  readonly img = img;
}

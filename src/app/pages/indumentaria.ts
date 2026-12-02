import { Component, inject } from '@angular/core';
import { img } from '../core/config';
import { ContentService } from '../core/content.service';
import { PageHeroComponent } from '../shared/page-hero.component';
import { RevealDirective } from '../shared/reveal.directive';

@Component({
  selector: 'app-indumentaria',
  imports: [PageHeroComponent, RevealDirective],
  template: `
    <app-page-hero title="Nuestra" accent="indumentaria" subtitle="Tradición en cada detalle." image="nosotros-guias.jpg" />
    <section class="section">
      <div class="container">
        <div class="grid grid-2">
          @for (piece of garments; track piece.name) {
            <article class="card" reveal>
              <div class="card-media card-media-tall"><img [src]="img(piece.image)" [alt]="'Traje de caporales: ' + piece.name" loading="lazy" /></div>
              <div class="card-body"><p class="kicker">Indumentaria caporal</p><h3>{{ piece.name }}</h3><p>{{ piece.description }}</p></div>
            </article>
          }
        </div>
      </div>
    </section>
  `,
})
export class IndumentariaPage {
  readonly garments = inject(ContentService).content().indumentaria;
  readonly img = img;
}

import { Component, inject } from '@angular/core';
import { ContentService } from '../core/content.service';
import { JoinCtaComponent } from '../shared/join-cta.component';
import { PageHeroComponent } from '../shared/page-hero.component';
import { RevealDirective } from '../shared/reveal.directive';
import { SectionHeadComponent } from '../shared/section-head.component';

@Component({
  selector: 'app-filiales',
  styleUrl: './filiales.css',
  imports: [PageHeroComponent, SectionHeadComponent, RevealDirective, JoinCtaComponent],
  template: `
    <app-page-hero kicker="Presencia en Bolivia" title="Nuestras" accent="filiales" subtitle="Nuestra presencia en cada ciudad." />
    <section class="section">
      <div class="container">
        <app-section-head kicker="Una sola familia" title="Presentes en" accent="toda Bolivia"
          intro="De los Andes a los llanos, cada filial lleva el mismo orgullo, la misma disciplina y el mismo ritmo de Mi Viejo." />
        <ul class="branch-list" reveal>
          @for (city of branches; track city) {
            <li class="branch">{{ city }}</li>
          }
        </ul>
      </div>
    </section>
    <app-join-cta />
  `,
})
export class FilialesPage {
  readonly branches = inject(ContentService).content().filiales;
}

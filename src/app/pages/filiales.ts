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
    <app-page-hero title="Nuestras" accent="filiales" subtitle="Nuestra presencia en cada ciudad." image="about-row-juveniles.jpg" />
    <section class="section branches-section">
      <div class="branches-bg" aria-hidden="true"></div>
      <div class="container">
        <app-section-head kicker="Una sola familia" title="Presentes en" accent="toda Bolivia"
          intro="De los Andes a los llanos, cada filial lleva el mismo orgullo, la misma disciplina y el mismo ritmo de Mi Viejo." />
        <ul class="branch-grid">
          @for (city of branches; track city; let i = $index) {
            <li class="branch" reveal [style.--i]="i">
              <span class="branch-index" aria-hidden="true">{{ (i + 1).toString().padStart(2, '0') }}</span>
              <span class="branch-pin" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/></svg>
              </span>
              <strong>{{ city }}</strong>
              <span class="branch-country"><i aria-hidden="true"></i>Bolivia</span>
            </li>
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

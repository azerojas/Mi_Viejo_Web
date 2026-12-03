import { Component, computed, inject, signal } from '@angular/core';
import { ContentService } from '../core/content.service';
import { JoinCtaComponent } from '../shared/join-cta.component';
import { PageHeroComponent } from '../shared/page-hero.component';
import { RevealDirective } from '../shared/reveal.directive';
import { SectionHeadComponent } from '../shared/section-head.component';

@Component({
  selector: 'app-nosotros',
  styleUrl: './nosotros.css',
  imports: [PageHeroComponent, SectionHeadComponent, RevealDirective, JoinCtaComponent],
  template: `
    <app-page-hero kicker="Fundador, guías y filas" title="Quiénes" accent="somos" subtitle="Más que una agrupación, una gran familia." />

    <section class="section" aria-labelledby="founder-title">
      <div class="container split">
        <div class="founder-plate" reveal>
          <p class="kicker">Fundador y director general</p>
          <p class="founder-name">Don Ramiro Mendoza Quispe</p>
          <p class="founder-since">Desde 2007</p>
        </div>
        <div class="prose" reveal>
          <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>El origen</p>
          <h2 id="founder-title">Una visión nacida del <em>respeto por el folclore</em></h2>
          <p>En 2007, Don Ramiro Mendoza reunió a doce jóvenes apasionados en el corazón de La Paz con un propósito claro: elevar la disciplina coreográfica del Caporal sin perder la mística callejera de las entradas folclóricas.</p>
          <p>Bajo su dirección, la agrupación ha representado la cultura boliviana en escenarios nacionales e internacionales, formando bailarines y líderes comprometidos con su identidad.</p>
          <blockquote><p>“El Caporal no se baila solo con los pies; se baila con la memoria de quienes nos precedieron y con el fuego de quienes hoy llevan el estandarte.”</p><cite>Ramiro Mendoza Quispe</cite></blockquote>
        </div>
      </div>
    </section>

    <section class="section section-alt" aria-labelledby="guides-title">
      <div class="container">
        <app-section-head kicker="Dirección coreográfica" title="Los guías" accent="de bloque" headingId="guides-title"
          intro="Quienes marcan el compás, pulen cada figura y transmiten la técnica y el carácter de la agrupación." />
        <ul class="guide-list">
          @for (g of guides; track g.name) {
            <li class="guide" reveal>
              <p class="guide-role">{{ g.role }} · {{ g.group }}</p>
              <h3>{{ g.name }}</h3>
              <p class="guide-years">{{ g.years }}</p>
              <p class="guide-text">{{ g.description }}</p>
            </li>
          }
        </ul>
      </div>
    </section>

    @if (ranks.length) {
      <section class="section" aria-labelledby="ranks-title">
        <div class="container">
          <app-section-head kicker="Nuestras filas" title="Las filas que dan" accent="vida al escenario" headingId="ranks-title"
            intro="Cada fila aporta su propio carácter: la ternura de los Juchuy, la fuerza de los Machos, la actitud de las Machas y la gracia de las Chinas." />
          <div class="rank-tabs" role="tablist" aria-label="Filas" (keydown.arrowright)="step(1)" (keydown.arrowleft)="step(-1)">
            @for (r of ranks; track r.name; let i = $index) {
              <button type="button" role="tab" [id]="'rank-tab-' + i" [attr.aria-selected]="i === rank()" aria-controls="rank-panel"
                [attr.tabindex]="i === rank() ? 0 : -1" (click)="rank.set(i)">{{ r.name }}</button>
            }
          </div>
          @let r = current();
          <div id="rank-panel" class="rank-panel" role="tabpanel" [attr.aria-labelledby]="'rank-tab-' + rank()">
            @for (x of [r]; track x.name) {
              <div class="rank-panel-inner">
                <p class="kicker">{{ x.label }}</p>
                <h3>{{ x.name }}</h3>
                <p>{{ x.description }}</p>
              </div>
            }
          </div>
        </div>
      </section>
    }

    <section class="section section-alt" aria-labelledby="purpose-title">
      <div class="container">
        <app-section-head kicker="Propósito" title="Misión y" accent="visión" headingId="purpose-title" />
        <div class="grid grid-2">
          <article class="card card-pad" reveal>
            <p class="kicker">Compromiso cultural</p>
            <h3>Nuestra misión</h3>
            <p>Preservar, enseñar y difundir la danza del Caporal con excelencia artística y respeto por sus raíces bolivianas, formando bailarines íntegros en un ambiente de disciplina, fraternidad y orgullo cultural.</p>
          </article>
          <article class="card card-pad card-accent" reveal>
            <p class="kicker">Proyección internacional</p>
            <h3>Nuestra visión</h3>
            <p>Consolidarnos como una agrupación referente del folclore boliviano a nivel nacional e internacional, reconocida por la fuerza de su puesta en escena, la calidad de su indumentaria y el legado vivo en cada nueva generación.</p>
          </article>
        </div>
      </div>
    </section>

    <app-join-cta />
  `,
})
export class NosotrosPage {
  private readonly content = inject(ContentService).content();
  readonly guides = this.content.guias;
  readonly ranks = this.content.filas;

  /** Fila seleccionada en las pestañas. */
  readonly rank = signal(0);
  readonly current = computed(() => this.ranks[this.rank()]);

  /** Flechas del teclado: mueve la selección y el foco a la pestaña vecina. */
  step(delta: number): void {
    const n = this.ranks.length;
    const i = (this.rank() + delta + n) % n;
    this.rank.set(i);
    document.getElementById(`rank-tab-${i}`)?.focus();
  }
}

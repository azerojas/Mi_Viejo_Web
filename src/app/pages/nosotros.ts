import { Component, computed, inject, signal } from '@angular/core';
import { img } from '../core/config';
import { ContentService } from '../core/content.service';
import { Guide } from '../core/models';
import { FanComponent, FanItem } from '../features/fan/fan.component';
import { RouletteComponent } from '../features/fan/roulette.component';
import { JoinCtaComponent } from '../shared/join-cta.component';
import { PageHeroComponent } from '../shared/page-hero.component';
import { RevealDirective } from '../shared/reveal.directive';
import { SectionHeadComponent } from '../shared/section-head.component';

@Component({
  selector: 'app-nosotros',
  styleUrl: './nosotros.css',
  imports: [FanComponent, RouletteComponent, PageHeroComponent, SectionHeadComponent, RevealDirective, JoinCtaComponent],
  template: `
    <app-page-hero title="Quiénes" accent="somos" subtitle="Más que una agrupación, una gran familia." image="about-row-machos.jpg" />

    <section class="section" aria-labelledby="founder-title">
      <div class="container split">
        <figure class="portrait" reveal>
          <img [src]="img('about-founder.jpg')" alt="Retrato de Don Ramiro Mendoza Quispe con traje de caporal" loading="lazy" />
          <figcaption><span class="kicker">Fundador y director general</span><strong>Don Ramiro Mendoza Quispe</strong><small>Desde 2007</small></figcaption>
        </figure>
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
        <app-fan class="fan-guides" [items]="guideItems" variant="compact" [active]="guide()" (hover)="guide.set($event)" />
        @let g = guides[guide()];
        <div class="fan-caption" aria-live="polite">
          @for (x of [g]; track x.name) {
            <div class="fan-caption-inner">
              <p class="kicker">{{ x.role }} · {{ x.group }}</p>
              <h3>{{ x.name }}</h3>
              <p class="fan-caption-meta">{{ x.years }}</p>
              <p>{{ x.description }}</p>
            </div>
          }
        </div>
      </div>
    </section>

    <section class="section" aria-labelledby="ranks-title">
      <div class="container">
        <app-section-head kicker="Nuestras filas" title="Las filas que dan" accent="vida al escenario" headingId="ranks-title"
          intro="Cada fila aporta su propio carácter: la ternura de los Juchuy, la fuerza de los Machos, la actitud de las Machas y la gracia de las Chinas." />
        <app-roulette [items]="dancerItems" [(active)]="dancer" aria-label="Bailarines de las filas" />
        <div class="rank-tabs" role="group" aria-label="Filas">
          @for (r of ranks; track r.name) {
            <button type="button" [class.active]="r.name === rank().name" (click)="selectRank(r.name)">{{ r.name }}</button>
          }
        </div>
        @let r = rank();
        <div class="fan-caption" aria-live="polite">
          @for (x of [r]; track x.name) {
            <div class="fan-caption-inner">
              <p class="kicker">{{ x.label }}</p>
              <h3>{{ x.name }}</h3>
              <p>{{ x.description }}</p>
            </div>
          }
        </div>
      </div>
    </section>

    <section class="section section-alt" aria-labelledby="purpose-title">
      <div class="container">
        <app-section-head kicker="Propósito" title="Misión y" accent="visión" headingId="purpose-title" />
        <div class="grid grid-2">
          <article class="card card-pad" reveal>
            <span class="icon-tile" aria-hidden="true">✦</span>
            <p class="kicker">Compromiso cultural</p>
            <h3>Nuestra misión</h3>
            <p>Preservar, enseñar y difundir la danza del Caporal con excelencia artística y respeto por sus raíces bolivianas, formando bailarines íntegros en un ambiente de disciplina, fraternidad y orgullo cultural.</p>
          </article>
          <article class="card card-pad card-accent" reveal>
            <span class="icon-tile" aria-hidden="true">◎</span>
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
  /** Guías ordenados para que el principal (el primero de GUIDES) quede al centro del abanico. */
  private readonly content = inject(ContentService).content();
  private readonly dancers = this.content.siluetasFilas;
  readonly ranks = this.content.filas;
  readonly guides = centerFirst(this.content.guias);
  readonly img = img;

  /** Guía destacado: por defecto la figura central del abanico. */
  readonly guide = signal(Math.floor((this.guides.length - 1) / 2));
  readonly guideItems: FanItem[] = this.guides.map((g) => ({ src: g.silhouette, alt: `${g.name}, ${g.role}`, label: `${g.name}, ${g.role}` }));

  readonly dancer = signal(Math.max(0, Math.floor((this.dancers.length - 1) / 2)));
  readonly dancerItems: FanItem[] = this.dancers.map((d) => ({ src: d.src, alt: `Bailarín de la fila ${d.rank}`, label: `Fila ${d.rank}` }));
  readonly rank = computed(() => this.ranks.find((r) => r.name === this.dancers[this.dancer()]?.rank) ?? this.ranks[0]);

  /** Gira la ruleta hasta el bailarín de esa fila más cercano al centro. */
  selectRank(name: string): void {
    const center = (this.dancers.length - 1) / 2;
    const best = this.dancers
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => d.rank === name)
      .sort((a, b) => Math.abs(a.i - center) - Math.abs(b.i - center))[0];
    if (best) this.dancer.set(best.i);
  }
}

/** Coloca al primer guía (el principal) en el centro del abanico. */
function centerFirst(guides: Guide[]): Guide[] {
  const [main, ...rest] = guides;
  if (!main) return [];
  const half = Math.ceil(rest.length / 2);
  return [...rest.slice(0, half), main, ...rest.slice(half)];
}

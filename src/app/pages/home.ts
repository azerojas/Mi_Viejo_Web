import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { ContentService } from '../core/content.service';
import { carnivalCountdown } from '../core/dates';
import { EventBoardComponent } from '../features/events/event-board.component';
import { NewsCarouselComponent } from '../features/news/news-carousel.component';
import { HistoryTimelineComponent } from '../features/timeline/history-timeline.component';
import { CountUpDirective } from '../shared/count-up.directive';
import { IconComponent } from '../shared/icon.component';
import { JoinCtaComponent } from '../shared/join-cta.component';
import { RevealDirective } from '../shared/reveal.directive';
import { SectionHeadComponent } from '../shared/section-head.component';

@Component({
  selector: 'app-home',
  styleUrl: './home.css',
  imports: [HistoryTimelineComponent, IconComponent, NewsCarouselComponent, CountUpDirective, RevealDirective, SectionHeadComponent, EventBoardComponent, JoinCtaComponent],
  template: `
    <section class="hero">
      <img class="hero-video" src="/assets/video/portada-poster.jpg" alt="" fetchpriority="high" />
      @if (videoReady()) {
        <video class="hero-video hero-video-clip" [class.is-playing]="playing()" autoplay muted loop playsinline preload="auto"
          aria-hidden="true" tabindex="-1" (loadedmetadata)="play($event)" (playing)="playing.set(true)">
          <source src="/assets/video/portada-480.mp4" type="video/mp4" media="(max-width: 768px)" />
          <source src="/assets/video/portada-720.mp4" type="video/mp4" />
        </video>
      }

      <div class="container hero-inner">
        <div class="hero-copy">
          <p class="kicker hero-anim"><span class="kicker-line" aria-hidden="true"></span>Folklore boliviano · Orgullo nacional</p>
          <h1 class="hero-anim" style="animation-delay: .15s"><em>Caporales</em> Mi Viejo</h1>
          <p class="lead hero-anim" style="animation-delay: .3s">Tradición que danza, pasión que nos une. Llevamos el orgullo boliviano a cada avenida.</p>
        </div>

        @let c = carnival();
        <article class="countdown-card" aria-labelledby="countdown-title">
          <div class="countdown-copy">
            <p class="kicker">Se acerca la fiesta más grande de Bolivia</p>
            <h2 id="countdown-title">Carnaval de <em>Oruro</em> {{ c.year }}</h2>
            <p class="countdown-date">{{ c.label }} · Oruro, Bolivia</p>
          </div>

          <div class="countdown" role="timer" aria-label="Tiempo restante para el Carnaval de Oruro">
            @for (value of c.values; track $index) {
              <div class="count-unit">
                @for (v of [value]; track $index) { <strong class="count-tick">{{ v }}</strong> }
                <span class="count-label"><span class="unit-long">{{ units[$index].long }}</span><span class="unit-short" aria-hidden="true">{{ units[$index].short }}</span></span>
              </div>
              @if (!$last) { <span class="count-sep" aria-hidden="true">:</span> }
            }
          </div>

          <div class="count-progress">
            <div class="count-bar" role="progressbar" [attr.aria-valuenow]="c.progress" aria-valuemin="0" aria-valuemax="100" aria-label="Camino al Carnaval">
              <span [style.width.%]="c.progress"></span>
            </div>
            <p><span>Camino al Carnaval</span><strong>{{ c.progress }}%</strong></p>
          </div>

          <p class="countdown-unesco"><span aria-hidden="true">✦</span> Obra Maestra del Patrimonio Oral e Intangible de la Humanidad · UNESCO</p>
        </article>
      </div>

      <button class="scroll-cue" type="button" (click)="scrollTo('historia')">Descubre más <app-icon name="chevron-down" /></button>
    </section>

    <section class="metrics" aria-label="Trayectoria de la agrupación">
      <div class="container metrics-grid">
        @for (m of content.cifras; track m.label) {
          <div class="metric" reveal>
            <strong><span [countUp]="m.value"></span>{{ m.suffix }}</strong>
            <span>{{ m.label }}</span>
          </div>
        }
      </div>
    </section>

    <section id="historia" class="section" aria-labelledby="home-history">
      <div class="container">
        <app-section-head class="section-head-lg" kicker="Nuestro camino" title="Nuestra" accent="historia" headingId="home-history"
          intro="Desde los primeros ensayos hasta las grandes entradas: así hemos crecido como familia." />
        @defer (on viewport; prefetch on idle) {
          <app-history-timeline [items]="content.historia" />
        } @placeholder {
          <div class="defer-slot" style="min-height: 40rem"></div>
        }
      </div>
    </section>

    <section id="eventos" class="section section-alt" aria-labelledby="home-events">
      <div class="container">
        <app-section-head kicker="Acompáñanos en el camino" title="Próximos" accent="eventos" headingId="home-events" />
        @defer (on viewport; prefetch on idle) {
          <app-event-board [events]="events()" [nextOnly]="true" />
        } @placeholder {
          <div class="defer-slot" style="min-height: 24rem"></div>
        }
      </div>
    </section>

    <section class="section news-section" aria-labelledby="home-news">
      <div class="container">
        <app-section-head kicker="Lo último de la familia" title="Últimas" accent="noticias" headingId="home-news" />
        @defer (on viewport; prefetch on idle) {
          <app-news-carousel [news]="news()" />
        } @placeholder {
          <div class="defer-slot" style="min-height: 36rem"></div>
        }
      </div>
    </section>

    <app-join-cta />
  `,
})
export class HomePage implements OnInit, OnDestroy {
  private readonly site = inject(ContentService);
  readonly content = this.site.content();
  readonly events = this.site.upcomingEvents;
  readonly news = this.site.newsByDate;
  readonly units = [
    { long: 'días', short: 'días' },
    { long: 'horas', short: 'horas' },
    { long: 'minutos', short: 'min' },
    { long: 'segundos', short: 'seg' },
  ];
  /** Sin video con ahorro de datos, conexión 2G o movimiento reducido: se muestra la imagen fija. */
  private readonly showVideo = shouldPlayVideo();
  /** El video se agrega cuando la página ya cargó, para no competir con el contenido inicial. */
  readonly videoReady = signal(false);
  readonly playing = signal(false);
  private videoTimer?: number;
  readonly carnival = signal(carnivalCountdown());
  private timer?: number;

  ngOnInit(): void {
    this.timer = window.setInterval(() => this.carnival.set(carnivalCountdown()), 1000);
    if (!this.showVideo) return;
    const start = () => (this.videoTimer = window.setTimeout(() => this.videoReady.set(true), 1200));
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
  }

  ngOnDestroy(): void {
    window.clearInterval(this.timer);
    window.clearTimeout(this.videoTimer);
  }

  play(event: Event): void {
    const video = event.target as HTMLVideoElement;
    video.muted = true;
    void video.play().catch(() => undefined);
  }

  scrollTo(id: string): void {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  }
}

type NetworkInfo = { saveData?: boolean; effectiveType?: string };

function shouldPlayVideo(): boolean {
  const connection = (navigator as Navigator & { connection?: NetworkInfo }).connection;
  if (connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType ?? '')) return false;
  return !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

import { AfterViewInit, Component, ElementRef, OnDestroy, effect, inject, input, model, signal, untracked } from '@angular/core';
import { Autoplay } from '../../core/autoplay';
import { circularOffset } from '../../core/text';
import { IconComponent } from '../../shared/icon.component';
import { SwipeDirective } from '../../shared/swipe.directive';
import { FanItem } from './fan.component';
import { SilhouetteAssetComponent } from './silhouette.component';

/**
 * Ruleta de siluetas: las figuras giran en un anillo 3D y siempre miran al frente.
 * Avanza sola, se pausa al pasar el cursor y admite flechas, deslizar, teclado y selección externa (`active`).
 */
@Component({
  selector: 'app-roulette',
  imports: [IconComponent, SilhouetteAssetComponent, SwipeDirective],
  styleUrl: './fan.css',
  host: {
    class: 'roulette',
    role: 'region',
    'aria-roledescription': 'carrusel',
    '[style.--r.px]': 'radius()',
    '(mouseenter)': 'autoplay.paused.set(true)',
    '(mouseleave)': 'autoplay.paused.set(false)',
    '(focusin)': 'autoplay.paused.set(true)',
    '(focusout)': 'autoplay.paused.set(false)',
    '(keydown.arrowleft)': 'step(-1)',
    '(keydown.arrowright)': 'step(1)',
  },
  template: `
    <div class="roulette-stage" [class.is-spinning]="intro()" (swipe)="step($event)">
      <div class="roulette-floor" aria-hidden="true"></div>
      @for (item of items(); track item.src; let i = $index) {
        @let a = angle(i);
        <button type="button" class="roulette-slot" [class.is-active]="i === active()" [attr.aria-label]="item.label"
          [attr.aria-pressed]="i === active()" [attr.tabindex]="i === active() ? 0 : -1"
          [style.transform]="'translateX(-50%) rotateY(' + a + 'deg) translateZ(var(--r)) rotateY(' + -a + 'deg)'"
          [style.--front]="front(a)" (click)="active.set(i)">
          <app-silhouette class="roulette-figure" [src]="item.src" [alt]="item.alt" [style.animation-delay.s]="-i * .37" />
        </button>
      }
    </div>
    <button class="round-btn roulette-arrow roulette-prev" type="button" (click)="step(-1)" aria-label="Anterior"><app-icon name="chevron-left" /></button>
    <button class="round-btn roulette-arrow roulette-next" type="button" (click)="step(1)" aria-label="Siguiente"><app-icon name="chevron-right" /></button>
  `,
})
export class RouletteComponent implements AfterViewInit, OnDestroy {
  readonly items = input.required<FanItem[]>();
  readonly active = model(0);

  readonly intro = signal(true);
  readonly radius = signal(320);
  readonly autoplay = new Autoplay(3200, () => this.step(1), this.intro);
  /** Giro acumulado (no se reduce al módulo para que la ruleta siempre gire por el camino más corto). */
  private readonly turn = signal(0);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private observer?: IntersectionObserver;
  private resize?: ResizeObserver;
  private introTimer?: number;

  constructor() {
    // Selección externa (botones de filas o clic): gira hasta la figura por el camino más corto.
    effect(() => {
      const target = this.active();
      const n = untracked(this.items).length;
      if (!n) return;
      const current = untracked(this.turn);
      const now = this.index(current, n);
      if (target === now) return;
      this.turn.set(current + circularOffset(target, now, n));
      this.autoplay.reset();
    });
  }

  ngAfterViewInit(): void {
    this.resize = new ResizeObserver(() => this.radius.set(Math.min(Math.max(this.host.clientWidth - 120, 160) * 0.4, 440)));
    this.resize.observe(this.host);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || typeof IntersectionObserver === 'undefined') {
      this.intro.set(false);
      return;
    }
    // Entrada: la ruleta da una vuelta completa al aparecer en pantalla.
    const n = this.items().length;
    this.turn.update((t) => t - n);
    this.observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      this.observer?.disconnect();
      requestAnimationFrame(() => {
        this.turn.update((t) => t + n);
        this.introTimer = window.setTimeout(() => this.intro.set(false), 2000);
      });
    }, { threshold: 0.3 });
    this.observer.observe(this.host);
    this.autoplay.start();
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.resize?.disconnect();
    window.clearTimeout(this.introTimer);
  }

  angle(i: number): number {
    return (i - this.turn()) * (360 / this.items().length);
  }

  /** 1 = figura al frente, 0 = al fondo de la ruleta. */
  front(a: number): number {
    return Math.round(((Math.cos((a * Math.PI) / 180) + 1) / 2) * 100) / 100;
  }

  step(dir: number): void {
    this.turn.set(Math.round(this.turn()) + dir);
    this.autoplay.reset();
    this.active.set(this.index(this.turn(), this.items().length));
  }

  private index(turn: number, n: number): number {
    return ((Math.round(turn) % n) + n) % n;
  }
}

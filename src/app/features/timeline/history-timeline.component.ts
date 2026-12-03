import { AfterViewInit, Component, ElementRef, OnDestroy, inject, input, signal, viewChildren } from '@angular/core';
import { img } from '../../core/config';
import { HistoryItem } from '../../core/models';


/**
 * Línea de tiempo vertical: la línea se va llenando con el scroll, una chispa luminosa marca el avance
 * y cada hito se enciende cuando la línea lo alcanza.
 */
@Component({
  selector: 'app-history-timeline',
  styleUrl: './history-timeline.css',
  host: {
    class: 'htl',
    '[style.--p]': 'progress()',
    '(window:scroll)': 'schedule()',
    '(window:resize)': 'schedule()',
  },
  template: `
    <div class="htl-line" aria-hidden="true">
      <span class="htl-track"></span>
      <span class="htl-fill"></span>
      <span class="htl-spark"></span>
    </div>
    <ol class="htl-list">
      @for (item of items(); track item.year; let i = $index) {
        <li #entry class="htl-item" [class.is-on]="i < reached()" [class.is-right]="i % 2 === 1">
          <span class="htl-node" aria-hidden="true"><i></i></span>
          <span class="htl-ghost" aria-hidden="true">{{ item.year }}</span>
          <article class="htl-card">
            @if (item.image) {
              <div class="htl-media">
                <img [src]="img(item.image)" [alt]="'Mi Viejo: ' + item.title" loading="lazy" />
                <span class="htl-year">{{ item.year }}</span>
              </div>
            } @else {
              <!-- Sin foto: el año encabeza la tarjeta -->
              <div class="htl-media htl-media-plain"><span class="htl-year">{{ item.year }}</span></div>
            }
            <div class="htl-copy">
              <p class="kicker">Capítulo {{ (i + 1).toString().padStart(2, '0') }}</p>
              <h3>{{ item.title }}</h3>
              <p>{{ item.text }}</p>
            </div>
          </article>
        </li>
      }
    </ol>
  `,
})
export class HistoryTimelineComponent implements AfterViewInit, OnDestroy {
  readonly items = input.required<HistoryItem[]>();
  readonly progress = signal(0);
  readonly reached = signal(0);
  readonly img = img;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly entries = viewChildren<ElementRef<HTMLElement>>('entry');
  private frame?: number;

  ngAfterViewInit(): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.progress.set(1);
      this.reached.set(this.items().length);
      return;
    }
    this.update();
  }

  ngOnDestroy(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
  }

  schedule(): void {
    if (this.frame || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = undefined;
      this.update();
    });
  }

  private update(): void {
    const box = this.host.getBoundingClientRect();
    const focus = innerHeight * 0.62;
    const p = Math.min(1, Math.max(0, (focus - box.top) / box.height));
    this.progress.set(Math.round(p * 1000) / 1000);
    const fillEnd = box.top + p * box.height;
    const nodes = this.entries().map((e) => e.nativeElement.querySelector('.htl-node')?.getBoundingClientRect());
    this.reached.set(nodes.filter((n) => n && n.top + n.height / 2 <= fillEnd + 1).length);
  }
}

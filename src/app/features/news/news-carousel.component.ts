import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Autoplay } from '../../core/autoplay';
import { img } from '../../core/config';
import { dateLabel } from '../../core/dates';
import { NewsItem } from '../../core/models';
import { circularOffset } from '../../core/text';
import { IconComponent } from '../../shared/icon.component';
import { PosterFitDirective } from '../../shared/poster-fit.directive';
import { SwipeDirective } from '../../shared/swipe.directive';

/** Carrusel giratorio de noticias: avanza solo, se detiene mientras el cursor o el foco están encima, y admite deslizar, flechas y teclado. Cada recuadro toma la proporción de su imagen. */
@Component({
  selector: 'app-news-carousel',
  imports: [IconComponent, SwipeDirective, PosterFitDirective],
  styleUrl: './news-carousel.css',
  host: {
    class: 'news-carousel',
    '[class.is-text]': 'textOnly()',
    role: 'region',
    'aria-roledescription': 'carrusel',
    'aria-label': 'Noticias',
    '(mouseenter)': 'autoplay.held.set(true)',
    '(mouseleave)': 'autoplay.held.set(false)',
    '(focusin)': 'autoplay.held.set(true)',
    '(focusout)': 'autoplay.held.set(false)',
    '(keydown.arrowleft)': 'go(-1)',
    '(keydown.arrowright)': 'go(1)',
  },
  template: `
    @let list = news();
    <div class="news-stage" (swipe)="go($event)">
      @for (item of list; track item.id; let i = $index) {
        @let o = offset(i);
        <a class="news-slide" [class.is-active]="o === 0" [style.--o]="o" [style.--abs]="o < 0 ? -o : o"
          [attr.aria-hidden]="o === 0 ? null : 'true'" [attr.tabindex]="o === 0 ? null : -1"
          [href]="'/noticias/' + item.id + '/'" (click)="open($event, i)" draggable="false">
          @if (item.image) { <img [src]="img(item.image)" [alt]="item.title" draggable="false" posterFit /> }
          <div class="news-slide-body">
            <p class="kicker">{{ dateLabel(item.date) }}</p>
            <h3>{{ item.title }}</h3>
            <p>{{ item.summary }}</p>
            <span class="news-read">Leer noticia <app-icon name="arrow-right" /></span>
          </div>
        </a>
      }
    </div>
    @if (list.length > 1) {
      <div class="news-controls">
        <button class="round-btn" type="button" (click)="go(-1)" aria-label="Noticia anterior"><app-icon name="chevron-left" /></button>
        <div class="news-dots">
          @for (item of list; track item.id; let i = $index) {
            <button type="button" class="news-dot" [class.active]="i === active()" [class.paused]="autoplay.paused()"
              [attr.aria-label]="'Ver noticia ' + (i + 1)" [attr.aria-current]="i === active() ? 'true' : null" (click)="select(i)">
              @if (i === active() && autoplay.running()) { <span [style.animation-duration.ms]="interval"></span> }
            </button>
          }
        </div>
        <button class="round-btn" type="button" (click)="go(1)" aria-label="Noticia siguiente"><app-icon name="chevron-right" /></button>
      </div>
    }
  `,
})
export class NewsCarouselComponent implements OnInit {
  readonly news = input.required<NewsItem[]>();
  readonly img = img;
  readonly dateLabel = dateLabel;
  readonly interval = 5000;
  readonly active = signal(0);
  /** Sin fotos, las tarjetas son más bajas: solo texto. */
  readonly textOnly = computed(() => this.news().every((n) => !n.image));
  readonly autoplay = new Autoplay(this.interval, () => this.go(1));
  private readonly router = inject(Router);

  ngOnInit(): void { this.autoplay.start(); }

  offset(i: number): number { return circularOffset(i, this.active(), this.news().length); }

  go(step: number): void {
    const n = this.news().length;
    if (n) this.select((this.active() + step + n) % n);
  }

  select(i: number): void {
    this.active.set(i);
    this.autoplay.reset();
  }

  /** La noticia del frente se abre; una lateral se trae al frente. Ctrl/Cmd+clic abre en otra pestaña como cualquier enlace. */
  open(event: MouseEvent, i: number): void {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    if (i === this.active()) void this.router.navigateByUrl(`/noticias/${this.news()[i]?.id}/`);
    else this.select(i);
  }
}

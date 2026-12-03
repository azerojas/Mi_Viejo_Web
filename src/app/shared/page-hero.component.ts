import { Component, computed, input } from '@angular/core';
import { img } from '../core/config';

/** Portada de las páginas internas. Con `image` lleva foto de fondo; sin ella es tipográfica y más baja. */
@Component({
  selector: 'app-page-hero',
  template: `
    <section class="page-hero" [class.page-hero-plain]="!src()">
      @if (src(); as url) { <img class="page-hero-bg" [src]="url" alt="" fetchpriority="high" /> }
      <div class="container page-hero-copy">
        <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>{{ kicker() }}</p>
        <h1>{{ title() }} @if (accent()) { <em>{{ accent() }}</em> }</h1>
        @if (subtitle()) { <p class="lead">{{ subtitle() }}</p> }
        <ng-content />
      </div>
    </section>
  `,
})
export class PageHeroComponent {
  readonly kicker = input.required<string>();
  readonly title = input.required<string>();
  readonly accent = input('');
  readonly subtitle = input('');
  readonly image = input('');
  readonly src = computed(() => (this.image() ? img(this.image()) : ''));
}

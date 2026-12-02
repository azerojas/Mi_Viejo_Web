import { Component, computed, input } from '@angular/core';
import { img } from '../core/config';

/** Portada de las páginas internas: imagen de fondo con título y subtítulo. */
@Component({
  selector: 'app-page-hero',
  template: `
    <section class="page-hero">
      <img class="page-hero-bg" [src]="src()" alt="" fetchpriority="high" />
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
  readonly kicker = input('Caporales Mi Viejo');
  readonly title = input.required<string>();
  readonly accent = input('');
  readonly subtitle = input('');
  readonly image = input.required<string>();
  readonly src = computed(() => img(this.image()));
}

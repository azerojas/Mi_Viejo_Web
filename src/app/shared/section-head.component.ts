import { Component, input } from '@angular/core';

/** Encabezado de sección: antetítulo, título con acento y texto opcional. */
@Component({
  selector: 'app-section-head',
  host: { class: 'section-head' },
  template: `
    <div>
      <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>{{ kicker() }}</p>
      <h2 [id]="headingId()">{{ title() }} @if (accent()) { <em>{{ accent() }}</em> }</h2>
    </div>
    @if (intro()) {
      <div class="section-head-intro"><p>{{ intro() }}</p></div>
    }
  `,
})
export class SectionHeadComponent {
  readonly kicker = input.required<string>();
  readonly title = input.required<string>();
  readonly accent = input('');
  readonly intro = input('');
  readonly headingId = input<string | null>(null);
}

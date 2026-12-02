import { Component, computed, input } from '@angular/core';
import { img } from '../../core/config';

/** Silueta recortada (PNG/WebP con transparencia). Sin marcos, fondos ni contenedores visibles. */
@Component({
  selector: 'app-silhouette',
  host: { class: 'silhouette', '[style.--s]': 'scale()' },
  styles: `
    :host { display: block; }
    img { display: block; width: auto; height: 100%; max-width: none; object-fit: contain; user-select: none; }
  `,
  template: `<img [src]="url()" [alt]="alt()" draggable="false" decoding="async" />`,
})
export class SilhouetteAssetComponent {
  readonly src = input.required<string>();
  readonly alt = input('');
  /** Escala relativa a la altura del abanico (1 = altura completa). */
  readonly scale = input(1);
  readonly url = computed(() => img(this.src()));
}

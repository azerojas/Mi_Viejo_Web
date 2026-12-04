import { Component, computed, input } from '@angular/core';
import { img } from '../../core/config';

/** Tono de fondo del marcador según el color elegido (solo decorativo; el nombre del color siempre va en texto). */
const TONES: Record<string, string> = { negro: '#171412', blanco: '#e9e2d9', cobre: '#a85a30' };
export const tone = (color: string) => TONES[color.trim().toLowerCase()] ?? '';

/**
 * Imagen del producto. Mientras no haya foto real, un marcador con el logo de Mi Viejo sobre el tono del color elegido.
 */
@Component({
  selector: 'app-product-art',
  template: `
    @if (src(); as url) {
      <img class="art-photo" [src]="url" [alt]="alt()" loading="lazy" />
    } @else {
      <div class="art-mark" [class.is-light]="light()" [style.--tone]="bg() || null" role="img" [attr.aria-label]="alt() ? alt() + ' (foto próximamente)' : null">
        <img src="/assets/images/logo-transparent.png" alt="" width="1080" height="1080" />
        <span>Foto próximamente</span>
      </div>
    }
  `,
  styles: `
    :host { display: block; aspect-ratio: 4 / 5; overflow: hidden; border-radius: inherit; }
    .art-photo { width: 100%; height: 100%; object-fit: cover; }
    .art-mark {
      --tone: #2a1d15;
      position: relative; display: grid; width: 100%; height: 100%; place-items: center;
      background: radial-gradient(70% 60% at 50% 42%, color-mix(in srgb, var(--tone), #fff 12%), var(--tone) 70%, color-mix(in srgb, var(--tone), #000 35%));
      transition: background .4s;
    }
    .art-mark img { width: 46%; height: auto; opacity: .92; filter: drop-shadow(0 1rem 1.5rem #0008); }
    .art-mark span {
      position: absolute; bottom: .9rem; color: #ffffff8c; font: 700 .62rem/1 var(--font-sans); letter-spacing: .18em; text-transform: uppercase;
    }
    .art-mark.is-light span { color: #1a120d99; }
    .art-mark.is-light img { filter: drop-shadow(0 .6rem 1rem #0004); }
  `,
})
export class ProductArtComponent {
  readonly image = input<string | null>(null);
  readonly color = input('');
  readonly alt = input('');
  readonly src = computed(() => (this.image() ? img(this.image()!) : ''));
  readonly bg = computed(() => tone(this.color()));
  readonly light = computed(() => this.color().trim().toLowerCase() === 'blanco');
}

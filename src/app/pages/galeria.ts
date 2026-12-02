import { Component, computed, effect, inject, signal } from '@angular/core';
import { img } from '../core/config';
import { ContentService } from '../core/content.service';
import { IconComponent } from '../shared/icon.component';
import { PageHeroComponent } from '../shared/page-hero.component';
import { RevealDirective } from '../shared/reveal.directive';

@Component({
  selector: 'app-galeria',
  styleUrl: './galeria.css',
  imports: [IconComponent, PageHeroComponent, RevealDirective],
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    <app-page-hero title="Nuestra" accent="galería" subtitle="Revive nuestros mejores momentos." image="about-row-machos.jpg" />
    <section class="section">
      <div class="container">
        <div class="gallery">
          @for (photo of photos; track photo.src; let i = $index) {
            <button type="button" class="gallery-item" reveal (click)="open.set(i)" [attr.aria-label]="'Ampliar foto: ' + photo.alt">
              <img [src]="img(photo.src)" [alt]="photo.alt" loading="lazy" />
            </button>
          }
        </div>
      </div>
    </section>

    @if (current(); as photo) {
      <div class="lightbox" role="dialog" aria-modal="true" [attr.aria-label]="photo.alt" (click)="close()">
        <figure (click)="$event.stopPropagation()">
          <img [src]="img(photo.src)" [alt]="photo.alt" />
          <figcaption>{{ photo.alt }} <span>{{ open()! + 1 }} / {{ photos.length }}</span></figcaption>
        </figure>
        <button type="button" class="lightbox-btn lightbox-close" (click)="close()" aria-label="Cerrar"><app-icon name="close" /></button>
        <button type="button" class="lightbox-btn lightbox-prev" (click)="step(-1, $event)" aria-label="Foto anterior"><app-icon name="chevron-left" /></button>
        <button type="button" class="lightbox-btn lightbox-next" (click)="step(1, $event)" aria-label="Foto siguiente"><app-icon name="chevron-right" /></button>
      </div>
    }
  `,
})
export class GaleriaPage {
  readonly photos = inject(ContentService).content().galeria;
  readonly img = img;
  readonly open = signal<number | null>(null);
  readonly current = computed(() => { const i = this.open(); return i === null ? null : this.photos[i]; });

  constructor() {
    effect((onCleanup) => {
      document.body.classList.toggle('no-scroll', this.open() !== null);
      onCleanup(() => document.body.classList.remove('no-scroll'));
    });
  }

  close(): void { this.open.set(null); }

  step(delta: number, event?: Event): void {
    event?.stopPropagation();
    const i = this.open();
    if (i !== null) this.open.set((i + delta + this.photos.length) % this.photos.length);
  }

  onKey(event: KeyboardEvent): void {
    if (this.open() === null) return;
    if (event.key === 'Escape') this.close();
    if (event.key === 'ArrowRight') this.step(1);
    if (event.key === 'ArrowLeft') this.step(-1);
  }
}

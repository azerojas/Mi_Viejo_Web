import { Component, ElementRef, afterRenderEffect, computed, effect, inject, signal, viewChild } from '@angular/core';
import { img } from '../core/config';
import { ContentService } from '../core/content.service';
import { IconComponent } from '../shared/icon.component';
import { JoinCtaComponent } from '../shared/join-cta.component';
import { PageHeroComponent } from '../shared/page-hero.component';
import { RevealDirective } from '../shared/reveal.directive';

@Component({
  selector: 'app-galeria',
  styleUrl: './galeria.css',
  imports: [JoinCtaComponent, IconComponent, PageHeroComponent, RevealDirective],
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    <app-page-hero kicker="Fotos de la agrupación" title="Nuestra" accent="galería" subtitle="Revive nuestros mejores momentos." />
    <section class="section">
      <div class="container">
        @if (!photos.length) {
          <div class="empty"><h2>Pronto, nuestras fotos</h2><p>Estamos reuniendo las imágenes de nuestras presentaciones. Vuelve pronto para revivirlas.</p></div>
        }
        <div class="gallery">
          @for (photo of photos; track photo.src; let i = $index) {
            <button type="button" class="gallery-item" reveal (click)="show(i, $event)" [attr.aria-label]="'Ampliar foto: ' + photo.alt">
              <img [src]="img(photo.src)" [alt]="photo.alt" loading="lazy" />
            </button>
          }
        </div>
      </div>
    </section>
    <app-join-cta />

    @if (current(); as photo) {
      <div #lightbox class="lightbox" role="dialog" aria-modal="true" [attr.aria-label]="photo.alt" (click)="close()">
        <figure (click)="$event.stopPropagation()">
          <img [src]="img(photo.src)" [alt]="photo.alt" />
          <figcaption>{{ photo.alt }} <span>{{ open()! + 1 }} / {{ photos.length }}</span></figcaption>
        </figure>
        <button #closeBtn type="button" class="lightbox-btn lightbox-close" (click)="close()" aria-label="Cerrar"><app-icon name="close" /></button>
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
  /** Solo cambia al abrir o cerrar, no al pasar de foto. */
  readonly isOpen = computed(() => this.open() !== null);
  readonly current = computed(() => { const i = this.open(); return i === null ? null : this.photos[i]; });

  private readonly lightbox = viewChild<ElementRef<HTMLElement>>('lightbox');
  private readonly closeBtn = viewChild<ElementRef<HTMLButtonElement>>('closeBtn');
  /** Botón de la miniatura que abrió el visor: recibe el foco de vuelta al cerrar. */
  private opener: HTMLElement | null = null;

  constructor() {
    effect((onCleanup) => {
      document.body.classList.toggle('no-scroll', this.open() !== null);
      onCleanup(() => document.body.classList.remove('no-scroll'));
    });
    // Al abrirse el visor, el foco pasa al botón Cerrar.
    afterRenderEffect(() => {
      if (this.isOpen()) this.closeBtn()?.nativeElement.focus({ preventScroll: true });
    });
  }

  show(i: number, event: Event): void {
    this.opener = event.currentTarget as HTMLElement;
    this.open.set(i);
  }

  close(): void {
    this.open.set(null);
    this.opener?.focus({ preventScroll: true });
    this.opener = null;
  }

  step(delta: number, event?: Event): void {
    event?.stopPropagation();
    const i = this.open();
    if (i !== null) this.open.set((i + delta + this.photos.length) % this.photos.length);
  }

  onKey(event: KeyboardEvent): void {
    if (this.open() === null) return;
    if (event.key === 'Escape') this.close();
    if (event.key === 'Tab') this.trapFocus(event);
    if (event.key === 'ArrowRight') this.step(1);
    if (event.key === 'ArrowLeft') this.step(-1);
  }

  /** Mientras el visor está abierto, Tab y Mayús+Tab recorren solo sus botones. */
  private trapFocus(event: KeyboardEvent): void {
    const box = this.lightbox()?.nativeElement;
    if (!box) return;
    const buttons = [...box.querySelectorAll<HTMLElement>('button')];
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    const inside = box.contains(document.activeElement);
    if (event.shiftKey && (document.activeElement === first || !inside)) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && (document.activeElement === last || !inside)) { event.preventDefault(); first?.focus(); }
  }
}

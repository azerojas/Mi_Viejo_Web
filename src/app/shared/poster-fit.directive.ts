import { Directive, ElementRef, inject } from '@angular/core';

/**
 * Marca con `is-poster` las imágenes verticales (afiches con texto) y pasa la proporción real
 * de la imagen a su contenedor como `--ar`, para que el recuadro se adapte a la imagen.
 */
@Directive({
  selector: 'img[posterFit]',
  host: { '(load)': 'check()' },
})
export class PosterFitDirective {
  private readonly el = inject<ElementRef<HTMLImageElement>>(ElementRef).nativeElement;

  check(): void {
    const { naturalWidth: w, naturalHeight: h } = this.el;
    this.el.classList.toggle('is-poster', h > w * 1.1);
    if (w && h) this.el.parentElement?.style.setProperty('--ar', `${w} / ${h}`);
  }
}

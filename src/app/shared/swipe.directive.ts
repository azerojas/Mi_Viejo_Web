import { Directive, ElementRef, OnDestroy, OnInit, inject, input, output } from '@angular/core';

/**
 * Detecta deslizamientos horizontales (dedo o ratón) y emite 1 (siguiente) o -1 (anterior).
 * Si hubo deslizamiento, cancela el clic que el navegador dispara al soltar, para no abrir enlaces sin querer.
 */
@Directive({ selector: '[swipe]', host: { '(pointerdown)': 'start($event)', '(pointerup)': 'end($event)', '(pointercancel)': 'startX = null' } })
export class SwipeDirective implements OnInit, OnDestroy {
  readonly threshold = input(40);
  readonly swipe = output<1 | -1>();
  startX: number | null = null;
  private swiped = false;
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly blockClick = (event: MouseEvent) => {
    if (!this.swiped) return;
    this.swiped = false;
    event.preventDefault();
    event.stopPropagation();
  };

  ngOnInit(): void { this.el.addEventListener('click', this.blockClick, true); }
  ngOnDestroy(): void { this.el.removeEventListener('click', this.blockClick, true); }

  start(event: PointerEvent): void {
    this.startX = event.clientX;
    this.swiped = false;
  }

  end(event: PointerEvent): void {
    if (this.startX === null) return;
    const dx = event.clientX - this.startX;
    this.startX = null;
    if (Math.abs(dx) < this.threshold()) return;
    this.swiped = true;
    this.swipe.emit(dx < 0 ? 1 : -1);
  }
}

import { Directive, ElementRef, OnDestroy, OnInit, inject, input } from '@angular/core';

/** Cuenta desde 0 hasta el valor indicado cuando el número entra en pantalla. */
@Directive({ selector: '[countUp]' })
export class CountUpDirective implements OnInit, OnDestroy {
  readonly countUp = input.required<number>();
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private observer?: IntersectionObserver;
  private frame?: number;

  ngOnInit(): void {
    const target = this.countUp();
    if (typeof IntersectionObserver === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.el.textContent = String(target);
      return;
    }
    this.el.textContent = '0';
    this.observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      this.observer?.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / 1800);
        this.el.textContent = String(Math.round(target * (1 - Math.pow(1 - t, 4))));
        if (t < 1) this.frame = requestAnimationFrame(tick);
      };
      this.frame = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    this.observer.observe(this.el);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    if (this.frame) cancelAnimationFrame(this.frame);
  }
}

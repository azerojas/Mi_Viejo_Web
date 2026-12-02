import { Directive, ElementRef, OnDestroy, OnInit, inject } from '@angular/core';

/** Hace aparecer el elemento con una animación suave cuando entra en pantalla. */
@Directive({ selector: '[reveal]', host: { class: 'reveal' } })
export class RevealDirective implements OnInit, OnDestroy {
  /** Un único observador compartido por todos los elementos (patrón Singleton). */
  private static observer?: IntersectionObserver;
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  ngOnInit(): void {
    if (typeof IntersectionObserver === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.el.classList.add('is-visible');
      return;
    }
    RevealDirective.observer ??= new IntersectionObserver((entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    RevealDirective.observer.observe(this.el);
  }

  ngOnDestroy(): void { RevealDirective.observer?.unobserve(this.el); }
}

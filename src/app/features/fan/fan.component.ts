import { AfterViewInit, Component, ElementRef, OnDestroy, inject, input, output, viewChildren } from '@angular/core';
import gsap from 'gsap';
import { FanSlot, FanVariant, fanLayout } from './fan-layout';
import { SilhouetteAssetComponent } from './silhouette.component';

export type FanItem = { src: string; alt: string; label: string };

/** FanAnimation: despliega las siluetas como una baraja en abanico al entrar en pantalla y gestiona la interacción. */
@Component({
  selector: 'app-fan',
  imports: [SilhouetteAssetComponent],
  styleUrl: './fan.css',
  host: { class: 'fan', '[class.fan-wide]': "variant() === 'wide'" },
  template: `
    <div class="fan-stage" #stage>
      @for (item of items(); track item.src; let i = $index) {
        <button #slot type="button" class="fan-slot" [class.is-active]="i === active()" [attr.aria-label]="item.label"
          [attr.aria-pressed]="i === active()" (mouseenter)="hover.emit(i)" (focus)="hover.emit(i)" (click)="hover.emit(i)">
          <span class="fan-lift"><app-silhouette class="fan-figure" [src]="item.src" [alt]="item.alt" /></span>
        </button>
      }
    </div>
  `,
})
export class FanComponent implements AfterViewInit, OnDestroy {
  readonly items = input.required<FanItem[]>();
  readonly variant = input<FanVariant>('compact');
  readonly active = input(-1);
  readonly hover = output<number>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly slots = viewChildren<ElementRef<HTMLElement>>('slot');
  private observer?: IntersectionObserver;
  private resize?: ResizeObserver;
  private ctx?: gsap.Context;
  private opened = false;

  ngAfterViewInit(): void {
    const els = this.slots().map((s) => s.nativeElement);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.ctx = gsap.context(() => {
      gsap.set(els, { xPercent: -50, transformOrigin: '50% 100%' });
      if (reduce || typeof IntersectionObserver === 'undefined') {
        this.place(els);
        this.opened = true;
        return;
      }
      gsap.set(els, { x: 0, y: 40, rotate: 0, scale: 0.82, opacity: 0 });
    }, this.host);

    if (!this.opened) {
      this.observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        this.observer?.disconnect();
        this.open(els);
      }, { threshold: 0.3 });
      this.observer.observe(this.host);
    }

    this.resize = new ResizeObserver(() => { if (this.opened) this.place(els); });
    this.resize.observe(this.host);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.resize?.disconnect();
    this.ctx?.revert();
  }

  private layout(els: HTMLElement[]): FanSlot[] {
    return fanLayout(els.length, this.host.clientWidth, this.variant());
  }

  private place(els: HTMLElement[]): void {
    this.layout(els).forEach((s, i) => gsap.set(els[i], { x: s.x, y: s.y, rotate: s.rotate, scale: s.scale, zIndex: s.z, opacity: 1 }));
  }

  private open(els: HTMLElement[]): void {
    const slots = this.layout(els);
    const center = (els.length - 1) / 2;
    const wide = this.variant() === 'wide';
    this.ctx?.add(() => {
      const tl = gsap.timeline({ onComplete: () => { this.opened = true; if (wide) this.sway(els); } });
      els.forEach((el, i) => gsap.set(el, { zIndex: slots[i].z }));
      // 1. Aparecen agrupadas (la figura central primero en el abanico compacto).
      tl.to(els, {
        opacity: 1, y: 0, scale: (i: number) => slots[i].scale * 0.9,
        duration: wide ? 0.5 : 0.7, ease: 'power2.out',
        stagger: wide ? { each: 0.05, from: 'center' } : (i: number) => Math.abs(i - center) * 0.18,
      });
      // 2. Se despliegan hacia ambos lados como una baraja de cartas.
      tl.to(els, {
        x: (i: number) => slots[i].x, y: (i: number) => slots[i].y, rotate: (i: number) => slots[i].rotate, scale: (i: number) => slots[i].scale,
        duration: wide ? 1.1 : 1.5, ease: wide ? 'back.out(1.3)' : 'expo.out',
        stagger: wide ? { each: 0.07, from: 'center' } : { each: 0.12, from: 'center' },
      }, wide ? '-=0.2' : '+=0.1');
    });
  }

  /** Movimiento sutil individual para dar sensación de vida (solo en el abanico amplio). */
  private sway(els: HTMLElement[]): void {
    this.ctx?.add(() => {
      els.forEach((el, i) => {
        const figure = el.querySelector('.fan-figure');
        if (!figure) return;
        gsap.to(figure, {
          y: -6 - (i % 3) * 3, rotate: i % 2 ? 1.6 : -1.6, transformOrigin: '50% 100%',
          duration: 1.4 + (i % 4) * 0.35, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: i * 0.13,
        });
      });
    });
  }
}

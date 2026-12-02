import { DestroyRef, Signal, inject, signal } from '@angular/core';

/**
 * Avance automático reutilizable para carruseles: cuenta el tiempo solo mientras no está en pausa
 * y la pestaña está visible, y llama a `next` al cumplirse el intervalo. Debe crearse en un contexto de inyección.
 */
export class Autoplay {
  readonly paused = signal(false);
  private elapsed = 0;
  private timer?: number;

  constructor(private readonly interval: number, private readonly next: () => void, private readonly blocked?: Signal<boolean>) {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  start(): void {
    if (this.timer !== undefined || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.timer = window.setInterval(() => {
      if (this.paused() || this.blocked?.() || document.hidden) return;
      this.elapsed += 100;
      if (this.elapsed >= this.interval) {
        this.elapsed = 0;
        this.next();
      }
    }, 100);
  }

  /** Reinicia la cuenta (por ejemplo, tras una navegación manual). */
  reset(): void { this.elapsed = 0; }

  stop(): void {
    window.clearInterval(this.timer);
    this.timer = undefined;
  }
}

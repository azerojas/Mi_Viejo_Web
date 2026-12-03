import { DestroyRef, Signal, computed, inject, signal } from '@angular/core';

/**
 * Avance automático reutilizable para carruseles. Debe crearse en un contexto de inyección.
 * - `held`: pausa momentánea mientras el cursor o el foco están encima.
 * Con movimiento reducido no arranca nunca.
 */
export class Autoplay {
  readonly held = signal(false);
  /** Verdadero si el avance automático llegó a arrancar. */
  readonly running = signal(false);
  readonly paused = computed(() => this.held());
  private elapsed = 0;
  private timer?: number;

  constructor(private readonly interval: number, private readonly next: () => void, private readonly blocked?: Signal<boolean>) {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  start(): void {
    if (this.timer !== undefined || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.running.set(true);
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

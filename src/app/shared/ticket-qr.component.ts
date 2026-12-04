import { Component, effect, input, signal } from '@angular/core';
import { qrMatrix } from '../core/qr';

/**
 * QR de una entrada, dibujado como un único trazo SVG desde la matriz del código (sin innerHTML ni imágenes `data:`).
 * El generador se descarga solo cuando hay una entrada que mostrar.
 */
@Component({
  selector: 'app-ticket-qr',
  host: { class: 'ticket-qr' },
  template: `
    @if (path(); as p) {
      <svg [attr.viewBox]="'0 0 ' + p.size + ' ' + p.size" role="img" [attr.aria-label]="label()" shape-rendering="crispEdges">
        <rect [attr.width]="p.size" [attr.height]="p.size" fill="#fff" />
        <path [attr.d]="p.d" fill="#120d0a" />
      </svg>
    } @else {
      <span class="ticket-qr-wait" aria-hidden="true"></span>
    }
  `,
  styles: `
    :host { display: block; aspect-ratio: 1; border-radius: .6rem; overflow: hidden; background: #fff; }
    svg { display: block; width: 100%; height: 100%; }
    .ticket-qr-wait { display: block; width: 100%; height: 100%; background: #ffffff14; }
  `,
})
export class TicketQrComponent {
  readonly code = input.required<string>();
  readonly label = input('Código QR de la entrada');
  readonly path = signal<{ size: number; d: string } | null>(null);

  constructor() {
    effect(() => {
      const code = this.code();
      void qrMatrix(code).then(({ count: n, dark }) => {
        if (code !== this.code()) return;
        const margin = 2;
        let d = '';
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (dark(r, c)) d += `M${c + margin} ${r + margin}h1v1h-1z`;
        this.path.set({ size: n + margin * 2, d });
      });
    });
  }
}

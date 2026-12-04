import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { img } from '../../core/config';
import { eventDate } from '../../core/dates';
import { EventItem } from '../../core/models';
import { TicketSalesService } from '../../core/ticket-sales.service';
import { IconComponent } from '../../shared/icon.component';
import { PosterFitDirective } from '../../shared/poster-fit.directive';
import { RevealDirective } from '../../shared/reveal.directive';

/** Acercamiento (.42 s) + desprendimiento del talón (.7 s) antes de navegar; coincide con events.css. */
const TEAR_MS = 1150;

/**
 * Evento destacado como entrada: cuerpo, perforación y talón con el día.
 * Al entrar por cualquiera de sus enlaces, el ticket se acerca, el talón se desprende y luego se navega.
 */
@Component({
  selector: 'app-event-featured',
  imports: [IconComponent, RevealDirective, PosterFitDirective],
  styleUrl: './events.css',
  template: `
    @let e = event();
    @let d = date();
    <article class="evhero" [class.evhero-plain]="!image()" [class.evhero-tbd]="!d.confirmed" [class.is-torn]="torn()" reveal>
      <div class="evhero-main">
        @if (image(); as src) {
          <a class="evhero-poster" [href]="link()" (click)="enter($event, link())" tabindex="-1" aria-hidden="true"><img [src]="src" alt="" posterFit /></a>
        }
        <div class="evhero-info">
          @let o = offer();
          <div class="evhero-chips">
            @if (e.category) { <span class="chip">{{ e.category }}</span> }
            @if (o.kind === 'tickets') {
              @if (o.onSale) { <span class="chip chip-live"><span class="status-dot" aria-hidden="true"></span>Entradas a la venta · desde {{ o.from }}</span> }
              @else { <span class="chip">Entradas agotadas</span> }
            } @else {
              <span class="chip chip-live"><span class="status-dot" aria-hidden="true"></span>Inscripción abierta · {{ o.fee || 'gratuita' }}</span>
            }
          </div>
          <h3><a [href]="link()" (click)="enter($event, link())">{{ e.title }}</a></h3>
          <p class="evhero-desc">{{ e.description }}</p>
          <ul class="evcard-info evhero-facts">
            <li><app-icon name="calendar" />{{ d.label }}@if (e.time) { · {{ e.time }} }</li>
            <li><app-icon name="pin" />{{ e.place }}</li>
          </ul>
          <div class="actions">
            @if (o.kind === 'tickets') {
              @if (o.onSale) { <a class="button button-primary" [href]="tickets()" (click)="enter($event, tickets())"><app-icon name="ticket" /> Comprar entrada</a> }
            } @else {
              <a class="button button-primary" [href]="enroll()" (click)="enter($event, enroll())"><app-icon name="ticket" /> Inscríbete ahora</a>
            }
            <a class="button button-ghost" [href]="link()" (click)="enter($event, link())">Ver detalles</a>
          </div>
        </div>
      </div>
      @if (d.confirmed) {
        <!-- Talón con la fecha; sin fecha confirmada no hay talón y la fecha se dice una sola vez, en los datos -->
        <a class="evhero-stub" [href]="link()" (click)="enter($event, link())" tabindex="-1" aria-hidden="true">
          <span class="evhero-stub-label">Entrada</span>
          <span class="evhero-stub-day">{{ d.day }}</span>
          <span class="evhero-stub-month">{{ d.month }}</span>
          <span class="evhero-stub-week">{{ d.weekday }}</span>
        </a>
      }
    </article>
  `,
})
export class EventFeaturedComponent {
  private readonly router = inject(Router);
  readonly event = input.required<EventItem>();
  readonly image = computed(() => { const name = this.event().image; return name ? img(name) : ''; });
  readonly date = computed(() => eventDate(this.event()));
  readonly link = computed(() => `/eventos/${this.event().id}/`);
  /** Inscribirse a un evento pide ingresar con la cuenta de miembro. */
  readonly enroll = computed(() => `/ingresar/?evento=${encodeURIComponent(this.event().id)}`);
  readonly tickets = computed(() => `/eventos/${this.event().id}/entradas/`);
  /** Entradas a la venta (comprar) o inscripción gratuita. */
  readonly offer = computed(() => this.sales.offer(this.event()));
  private readonly sales = inject(TicketSalesService);
  readonly torn = signal(false);
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  /** Igual que routerLink: createUrlTree normaliza la barra final de "/eventos/x/" y conserva la consulta (?evento=…). */
  private go(url: string): void {
    const [path, query = ''] = url.split('?');
    void this.router.navigateByUrl(this.router.createUrlTree([path], { queryParams: Object.fromEntries(new URLSearchParams(query)) }));
  }

  /** Corta la entrada y navega. Clics con modificador (pestaña nueva) siguen su curso normal. */
  enter(event: MouseEvent, url: string): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (this.torn()) return;
    const instant = !this.date().confirmed || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (instant) { this.go(url); return; }
    this.torn.set(true);
    this.timer = setTimeout(() => this.go(url), TEAR_MS);
  }
}

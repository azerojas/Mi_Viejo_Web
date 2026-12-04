import { Component, OnDestroy, OnInit, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { img } from '../core/config';
import { ContentService } from '../core/content.service';
import { eventDate } from '../core/dates';
import { ApiError, Catalog, Order, SessionService, bs } from '../core/session.service';
import { IconComponent } from '../shared/icon.component';
import { TicketArt, saveTicketImage, saveTicketImages, ticketArt } from '../core/ticket-image';
import { TicketQrComponent } from '../shared/ticket-qr.component';

/** Selección guardada mientras la persona ingresa o se registra (solo cantidades: nada sensible). */
const CART = 'mv:cart';
type Cart = { event: string; qty: Record<string, number> };

const ORDER_ERRORS: Record<string, string> = {
  sold_out: 'Justo se agotaron algunas entradas. Revisa las cantidades e inténtalo de nuevo.',
  event_past: 'Este evento ya pasó.',
  ticket_type_unavailable: 'Ese tipo de entrada ya no está a la venta.',
};
const errorText = (err: unknown, codes: Record<string, string> = {}) =>
  err instanceof ApiError ? (codes[err.code] ?? err.message) : 'Ocurrió un error. Inténtalo de nuevo.';

/**
 * Venta de entradas de un evento (boletería). Ver tipos y precios es libre; para continuar hace falta una cuenta.
 * Sin sesión, la selección se guarda y, tras ingresar o registrarse, se vuelve aquí con todo como estaba.
 */
@Component({
  selector: 'app-entradas',
  imports: [IconComponent, RouterLink],
  styleUrls: ['./ingresar.css', './entradas.css'],
  template: `
    <section class="login shop">
      <div class="login-glow" aria-hidden="true"></div>
      <div class="container shop-layout">
        @if (event(); as e) {
          <aside class="shop-event">
            @if (e.image) { <img [src]="img(e.image)" alt="" /> }
            <div>
              <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>Entradas</p>
              <h1>{{ e.title }}</h1>
              <ul class="shop-facts">
                <li><app-icon name="calendar" />{{ date().label }}@if (e.time) { · {{ e.time }} }</li>
                <li><app-icon name="pin" />{{ e.place }}</li>
              </ul>
              <a class="shop-back" [routerLink]="'/eventos/' + e.id + '/'"><app-icon name="arrow-left" /> Ver el evento</a>
            </div>
          </aside>
        }

        <div class="login-card shop-card">
          <div class="login-card-head">
            <h2>Elige tus entradas</h2>
            <p>Puedes verlas sin cuenta. Para comprar, ingresa o crea tu cuenta de fraterno.</p>
          </div>

          @if (!session.enabled) {
            <p class="login-notice" role="status">
              La venta en línea todavía no está habilitada. Para reservar, escríbenos con el botón de WhatsApp de la esquina.
            </p>
          } @else if (loading()) {
            <p class="account-empty" role="status">Cargando entradas…</p>
          } @else if (catalog(); as c) {
            @if (!c.types.length) {
              <p class="login-notice" role="status">Este evento no tiene venta de entradas. <a [routerLink]="'/ingresar/'" [queryParams]="{ evento: id() }">Inscríbete aquí</a>.</p>
            } @else {
              <ul class="shop-types">
                @for (t of c.types; track t.id) {
                  @let n = qty()[t.id] ?? 0;
                  @let soldOut = !t.salesOpen || t.available === 0;
                  <li [class.is-out]="soldOut" [class.is-picked]="n > 0">
                    <div class="shop-type">
                      <strong>{{ t.name }}</strong>
                      @if (t.description) { <small>{{ t.description }}</small> }
                      <span class="shop-price">{{ bs(t.priceCents) }}</span>
                      @if (soldOut) { <span class="shop-badge">Agotado</span> }
                      @else if (t.available <= 20) { <span class="shop-badge is-low">Quedan {{ t.available }}</span> }
                    </div>
                    @if (!soldOut) {
                      <div class="shop-stepper" role="group" [attr.aria-label]="'Cantidad de entradas ' + t.name">
                        <button type="button" (click)="step(t.id, -1)" [disabled]="n === 0" [attr.aria-label]="'Quitar una entrada ' + t.name"><app-icon name="minus" /></button>
                        <output [attr.aria-label]="n + ' entradas ' + t.name" aria-live="polite">{{ n }}</output>
                        <button type="button" (click)="step(t.id, 1)" [disabled]="n >= limit(t)" [attr.aria-label]="'Agregar una entrada ' + t.name"><app-icon name="plus" /></button>
                      </div>
                    }
                  </li>
                }
              </ul>

              <div class="shop-total">
                <span>Total{{ count() ? ' · ' + count() + (count() === 1 ? ' entrada' : ' entradas') : '' }}</span>
                <strong>{{ bs(total()) }}</strong>
              </div>

              @if (error()) { <p class="login-notice is-error" role="alert">{{ error() }}</p> }

              @if (session.user()) {
                <button class="button button-primary login-submit" type="button" (click)="reserve()" [disabled]="!count() || busy()">
                  <app-icon name="ticket" /> {{ busy() ? 'Reservando…' : 'Continuar al pago' }}
                </button>
                <p class="field-hint shop-hint"><app-icon name="clock" /> Al continuar te guardamos las entradas {{ c.holdMinutes }} minutos. Máximo {{ c.maxPerPerson }} por persona.</p>
              } @else {
                <button class="button button-primary login-submit" type="button" (click)="toLogin()" [disabled]="!count()">
                  Ingresar para comprar <app-icon name="arrow-right" />
                </button>
                <p class="login-join">¿Primera vez? <a routerLink="/registro/" [queryParams]="{ volver: back() }" (click)="saveCart()">Crea tu cuenta de fraterno</a></p>
              }
            }
          } @else {
            <p class="login-notice is-error" role="alert">{{ error() || 'No encontramos este evento.' }}</p>
          }
        </div>
      </div>
    </section>
  `,
})
export class EntradasPage implements OnInit {
  readonly id = input('');
  readonly img = img;
  readonly bs = bs;
  readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly site = inject(ContentService);
  readonly event = computed(() => this.site.event(this.id()));
  readonly date = computed(() => eventDate({ date: this.event()?.date ?? '' }));
  readonly back = computed(() => `/eventos/${this.id()}/entradas/`);
  readonly catalog = signal<Catalog | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly qty = signal<Record<string, number>>({});
  readonly count = computed(() => Object.values(this.qty()).reduce((a, b) => a + b, 0));
  readonly total = computed(() => (this.catalog()?.types ?? []).reduce((sum, t) => sum + t.priceCents * (this.qty()[t.id] ?? 0), 0));
  /** Una clave por intento de compra: si la red falla y se reintenta, el servidor devuelve la misma reserva. */
  private key = crypto.randomUUID();

  async ngOnInit(): Promise<void> {
    if (!this.session.enabled) return this.loading.set(false);
    try {
      this.catalog.set(await this.session.catalog(this.id()));
      this.restoreCart();
    } catch (err) {
      this.error.set(errorText(err));
    } finally {
      this.loading.set(false);
    }
  }

  limit(t: Catalog['types'][number]): number {
    const others = this.count() - (this.qty()[t.id] ?? 0);
    return Math.min(t.available, t.maxPerOrder, (this.catalog()?.maxPerPerson ?? 10) - others);
  }

  step(id: string, delta: number): void {
    const t = this.catalog()?.types.find((x) => x.id === id);
    if (!t) return;
    const next = Math.max(0, Math.min(this.limit(t), (this.qty()[id] ?? 0) + delta));
    this.qty.update((q) => ({ ...q, [id]: next }));
    this.error.set('');
    this.key = crypto.randomUUID();
  }

  saveCart(): void {
    sessionStorage.setItem(CART, JSON.stringify({ event: this.id(), qty: this.qty() } satisfies Cart));
  }

  private restoreCart(): void {
    try {
      const cart = JSON.parse(sessionStorage.getItem(CART) ?? 'null') as Cart | null;
      if (cart?.event !== this.id()) return;
      const valid = new Set(this.catalog()?.types.map((t) => t.id));
      this.qty.set(Object.fromEntries(Object.entries(cart.qty).filter(([id, n]) => valid.has(id) && Number.isInteger(n) && n > 0)));
    } catch {
      /* selección dañada: se ignora */
    } finally {
      sessionStorage.removeItem(CART);
    }
  }

  toLogin(): void {
    this.saveCart();
    void this.router.navigate(['/ingresar/'], { queryParams: { volver: this.back() } });
  }

  async reserve(): Promise<void> {
    const items = Object.entries(this.qty()).filter(([, n]) => n > 0).map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity }));
    if (!items.length) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const order = await this.session.createOrder(this.id(), items, this.key);
      void this.router.navigate(['/compra', order.id]);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return this.toLogin();
      this.error.set(errorText(err, ORDER_ERRORS));
      if (err instanceof ApiError && err.code === 'sold_out') this.catalog.set(await this.session.catalog(this.id()).catch(() => this.catalog()));
      this.key = crypto.randomUUID();
    } finally {
      this.busy.set(false);
    }
  }
}

/**
 * Pago de una reserva: resumen, tiempo que queda y la pasarela. Con el proveedor de prueba no se cobra nada.
 * Al confirmarse, muestra las entradas con su QR.
 */
@Component({
  selector: 'app-compra',
  imports: [IconComponent, RouterLink, TicketQrComponent],
  styleUrls: ['./ingresar.css', './entradas.css'],
  template: `
    <section class="login shop">
      <div class="login-glow" aria-hidden="true"></div>
      <div class="container shop-checkout">
        @if (order(); as o) {
          @if (o.status === 'paid') {
            <header class="shop-done">
              <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>Compra {{ o.code }}</p>
              <h1>¡Listo! <em>Nos vemos en la fiesta</em></h1>
              <p class="lead">Te enviamos las entradas por correo. Muestra el QR de cada una al ingresar: cada código vale una sola vez.</p>
              @if (saved() === 'done') {
                <p class="shop-saved" role="status"><app-icon name="download" /> {{ o.tickets.length === 1 ? 'Guardamos tu entrada' : 'Guardamos tus ' + o.tickets.length + ' entradas' }} como imagen en tu dispositivo.</p>
              } @else if (saved() === 'saving') {
                <p class="shop-saved" role="status"><app-icon name="download" /> Guardando tus entradas como imagen…</p>
              } @else if (saved() === 'failed') {
                <p class="login-notice is-error" role="alert">No pudimos guardar la imagen. Usa el botón «Guardar imagen» de cada entrada.</p>
              }
            </header>
            <ul class="shop-tickets">
              @for (t of o.tickets; track t.id; let i = $index) {
                <li class="shop-ticket">
                  <app-ticket-qr [code]="t.code" [label]="'QR de la entrada ' + (i + 1) + ', ' + t.type" />
                  <div>
                    <span>{{ t.type }} · {{ i + 1 }} de {{ o.tickets.length }}</span>
                    <strong>{{ o.event.title }}</strong>
                    <small>{{ label(o.event.date) }} · {{ o.event.place }}</small>
                    <button class="shop-save" type="button" (click)="saveOne(o, i)"><app-icon name="download" /> Guardar imagen</button>
                  </div>
                </li>
              }
            </ul>
            <a class="button button-primary shop-cta" routerLink="/mis-compras/">Ver mis compras <app-icon name="arrow-right" /></a>
          } @else {
            <div class="login-card shop-card">
              <div class="login-card-head">
                <h2>Tu reserva</h2>
                <p>{{ o.event.title }} · {{ label(o.event.date) }}</p>
              </div>

              <ul class="shop-lines">
                @for (it of o.items; track it.ticketTypeId) {
                  <li><span>{{ it.quantity }} × {{ it.name }}</span><span>{{ bs(it.unitPriceCents * it.quantity) }}</span></li>
                }
                <li class="shop-lines-total"><span>Total</span><strong>{{ bs(o.totalCents) }}</strong></li>
              </ul>

              @if (o.status === 'pending' && left() > 0) {
                <p class="shop-timer" [class.is-urgent]="left() <= 60" role="timer" aria-live="off">
                  <app-icon name="clock" /> Te guardamos las entradas por <strong>{{ clock() }}</strong>
                </p>
                @if (error()) { <p class="login-notice is-error" role="alert">{{ error() }}</p> }

                @if (gateway()) {
                  <div class="shop-gateway" role="group" aria-labelledby="gw-title">
                    <p id="gw-title" class="shop-gateway-head"><app-icon name="shield" /> Pasarela de prueba</p>
                    <p class="field-hint">Modo de prueba: no se realiza ningún cobro. Elige el resultado del pago.</p>
                    <button class="button button-primary login-submit" type="button" (click)="simulate('approved')" [disabled]="busy()">{{ busy() ? 'Procesando…' : 'Simular pago aprobado' }}</button>
                    <button class="button button-ghost login-submit" type="button" (click)="simulate('rejected')" [disabled]="busy()">Simular pago rechazado</button>
                  </div>
                } @else {
                  <button class="button button-primary login-submit" type="button" (click)="pay()" [disabled]="busy()">
                    {{ busy() ? 'Abriendo el pago…' : 'Pagar ' + bs(o.totalCents) }}
                  </button>
                }
                <button class="shop-link" type="button" (click)="cancel()" [disabled]="busy()">Cancelar reserva</button>
              } @else {
                <p class="login-notice is-error" role="alert">
                  {{ o.status === 'cancelled' ? 'Cancelaste esta reserva.' : 'Tu reserva venció y las entradas se liberaron.' }}
                </p>
                <a class="button button-primary login-submit" [routerLink]="'/eventos/' + o.event.slug + '/entradas/'">Elegir entradas de nuevo</a>
              }
            </div>
          }
        } @else if (error()) {
          <div class="login-card shop-card">
            <p class="login-notice is-error" role="alert">{{ error() }}</p>
            <a class="button button-ghost login-submit" routerLink="/mis-compras/">Ir a mis compras</a>
          </div>
        } @else {
          <p class="account-empty" role="status">Cargando tu reserva…</p>
        }
      </div>
    </section>
  `,
})
export class CompraPage implements OnInit, OnDestroy {
  readonly id = input('');
  readonly bs = bs;
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  readonly order = signal<Order | null>(null);
  readonly gateway = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  /** Guardado automático de las entradas como imagen, al confirmarse el pago. */
  readonly saved = signal<'' | 'saving' | 'done' | 'failed'>('');
  private readonly now = signal(Date.now());
  private timer?: ReturnType<typeof setInterval>;
  readonly left = computed(() => {
    const o = this.order();
    return o ? Math.max(0, Math.floor((new Date(o.expiresAt).getTime() - this.now()) / 1000)) : 0;
  });
  readonly clock = computed(() => `${Math.floor(this.left() / 60)}:${String(this.left() % 60).padStart(2, '0')}`);

  constructor() {
    // Sin sesión no hay reserva que mostrar.
    effect(() => {
      if (this.session.restored() && !this.session.user()) void this.router.navigate(['/ingresar/'], { queryParams: { volver: `/compra/${this.id()}` } });
    });
  }

  async ngOnInit(): Promise<void> {
    this.timer = setInterval(() => this.now.set(Date.now()), 1000);
    try {
      this.order.set(await this.session.order(this.id()));
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) this.error.set(err instanceof ApiError && err.status === 404 ? 'No encontramos esta reserva.' : errorText(err));
    }
  }

  ngOnDestroy(): void {
    clearInterval(this.timer);
  }

  label(date: string | null): string {
    return eventDate({ date: date ?? '' }).label;
  }

  async pay(): Promise<void> {
    await this.run(async () => {
      const r = await this.session.pay(this.id());
      this.order.set(r.order);
      if (r.action.type === 'simulated') this.gateway.set(true);
      else if (r.action.type === 'redirect') location.assign(r.action.url);
    });
  }

  async simulate(outcome: 'approved' | 'rejected'): Promise<void> {
    await this.run(async () => {
      const o = await this.session.simulatePayment(this.id(), outcome);
      this.order.set(o);
      // Recién pagada: las entradas se guardan solas como imagen (abrir una compra vieja no descarga nada).
      if (o.status === 'paid') void this.saveAll(o);
    });
  }

  private art(o: Order, i: number): TicketArt {
    const t = o.tickets[i];
    return ticketArt({ code: t.code, type: t.type, orderCode: o.code, event: o.event }, i + 1, o.tickets.length);
  }

  private async saveAll(o: Order): Promise<void> {
    if (!o.tickets.length) return;
    this.saved.set('saving');
    try {
      await saveTicketImages(o.tickets.map((_, i) => this.art(o, i)));
      this.saved.set('done');
    } catch {
      this.saved.set('failed');
    }
  }

  async saveOne(o: Order, i: number): Promise<void> {
    try {
      await saveTicketImage(this.art(o, i));
    } catch {
      this.saved.set('failed');
    }
  }

  async cancel(): Promise<void> {
    if (!confirm('¿Cancelar la reserva? Las entradas quedarán libres para otras personas.')) return;
    await this.run(async () => {
      await this.session.cancelOrder(this.id());
      this.order.set(await this.session.order(this.id()));
    });
  }

  private async run(fn: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      await fn();
    } catch (err) {
      this.error.set(errorText(err));
      // La reserva pudo vencer o cambiar: se vuelve a leer.
      if (err instanceof ApiError && err.status === 409) this.order.set(await this.session.order(this.id()).catch(() => this.order()));
    } finally {
      this.busy.set(false);
    }
  }
}

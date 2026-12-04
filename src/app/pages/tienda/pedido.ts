import { Component, OnDestroy, OnInit, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { BagService, variantLabel } from '../../core/bag.service';
import { ApiError, SessionService, StoreOrder, bs } from '../../core/session.service';
import { IconComponent } from '../../shared/icon.component';

const errorText = (err: unknown) => (err instanceof ApiError ? err.message : 'Ocurrió un error. Inténtalo de nuevo.');

/** Pago de un pedido de la tienda (tiempo que queda y pasarela de prueba) y, una vez pagado, la confirmación con la entrega. */
@Component({
  selector: 'app-pedido',
  imports: [IconComponent, RouterLink],
  styleUrls: ['../ingresar.css', '../entradas.css', './tienda.css'],
  template: `
    <section class="login shop">
      <div class="login-glow" aria-hidden="true"></div>
      <div class="container shop-checkout">
        @if (order(); as o) {
          @if (o.status === 'paid') {
            <header class="shop-done">
              <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>Pedido {{ o.code }}</p>
              <h1>¡Gracias! <em>Tu pedido está confirmado</em></h1>
              <p class="lead">Te enviamos el detalle por correo.
                {{ o.fulfillment === 'pickup' ? 'Te avisaremos cuando esté listo para recoger.' : 'Te avisaremos cuando salga hacia tu dirección.' }}</p>
            </header>
          }

          <div class="login-card shop-card">
            <div class="login-card-head">
              <h2>{{ o.status === 'paid' ? 'Detalle del pedido' : 'Tu pedido' }}</h2>
              <p>Pedido {{ o.code }}</p>
            </div>

            <ul class="shop-lines">
              @for (it of o.items; track it.variantId) {
                <li><span>{{ it.quantity }} × {{ it.name }}@if (label(it)) { <small> · {{ label(it) }}</small> }</span><span>{{ bs(it.unitPriceCents * it.quantity) }}</span></li>
              }
              <li><span>Envío</span><span>{{ o.shippingCents ? bs(o.shippingCents) : 'Sin costo' }}</span></li>
              <li class="shop-lines-total"><span>Total</span><strong>{{ bs(o.totalCents) }}</strong></li>
            </ul>

            <div class="ck-delivery">
              <app-icon [name]="o.fulfillment === 'pickup' ? 'pin' : 'truck'" />
              <div>
                @if (o.fulfillment === 'pickup') {
                  <strong>Recojo</strong>
                  <span>{{ o.pickup?.place }}</span>
                  <small>Recoge: {{ o.recipient }} · {{ o.phone }}</small>
                } @else {
                  <strong>Envío a domicilio</strong>
                  <span>{{ o.address }}, {{ o.city }}</span>
                  @if (o.reference) { <small>{{ o.reference }}</small> }
                  <small>Recibe: {{ o.recipient }} · {{ o.phone }}</small>
                }
              </div>
            </div>

            @if (o.status === 'paid') {
              <a class="button button-primary login-submit" routerLink="/mis-compras/">Ver mis pedidos <app-icon name="arrow-right" /></a>
              <a class="button button-ghost login-submit" routerLink="/tienda/">Seguir comprando</a>
            } @else if (o.status === 'pending' && left() > 0) {
              <p class="shop-timer" [class.is-urgent]="left() <= 60" role="timer" aria-live="off">
                <app-icon name="clock" /> Te guardamos los productos por <strong>{{ clock() }}</strong>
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
                <button class="button button-primary login-submit" type="button" (click)="pay()" [disabled]="busy()">{{ busy() ? 'Abriendo el pago…' : 'Pagar ' + bs(o.totalCents) }}</button>
              }
              <button class="shop-link" type="button" (click)="cancel()" [disabled]="busy()">Cancelar pedido</button>
            } @else {
              <p class="login-notice is-error" role="alert">{{ o.status === 'cancelled' ? 'Cancelaste este pedido.' : 'Tu reserva venció y los productos se liberaron.' }}</p>
              <a class="button button-primary login-submit" routerLink="/tienda/bolsa/">Volver a mi bolsa</a>
            }
          </div>
        } @else if (error()) {
          <div class="login-card shop-card">
            <p class="login-notice is-error" role="alert">{{ error() }}</p>
            <a class="button button-ghost login-submit" routerLink="/tienda/">Ir a la tienda</a>
          </div>
        } @else {
          <p class="account-empty" role="status">Cargando tu pedido…</p>
        }
      </div>
    </section>
  `,
  styles: `
    .shop-lines small { color: var(--text-soft); }
    .shop-lines li > span:last-child { flex: none; white-space: nowrap; }
    .ck-delivery { display: flex; gap: .8rem; border: 1px solid #ffffff1a; border-radius: 1rem; padding: .9rem 1rem; background: #0a080799; }
    .ck-delivery .icon { width: 1.3rem; height: 1.3rem; flex: none; color: var(--brand); }
    .ck-delivery div { display: grid; gap: .2rem; min-width: 0; }
    .ck-delivery strong { font: 700 1.05rem/1.1 var(--font-heading); text-transform: uppercase; }
    .ck-delivery span { color: #ffffffd9; font-size: .92rem; overflow-wrap: anywhere; }
    .ck-delivery small { color: var(--text-soft); font-size: .8rem; overflow-wrap: anywhere; }
  `,
})
export class PedidoPage implements OnInit, OnDestroy {
  readonly id = input('');
  readonly bs = bs;
  readonly label = variantLabel;
  private readonly session = inject(SessionService);
  private readonly bag = inject(BagService);
  private readonly router = inject(Router);
  readonly order = signal<StoreOrder | null>(null);
  readonly gateway = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  private readonly now = signal(Date.now());
  private timer?: ReturnType<typeof setInterval>;
  readonly left = computed(() => {
    const o = this.order();
    return o ? Math.max(0, Math.floor((new Date(o.expiresAt).getTime() - this.now()) / 1000)) : 0;
  });
  readonly clock = computed(() => `${Math.floor(this.left() / 60)}:${String(this.left() % 60).padStart(2, '0')}`);

  constructor() {
    effect(() => {
      if (this.session.restored() && !this.session.user()) void this.router.navigate(['/ingresar/'], { queryParams: { volver: `/tienda/pedido/${this.id()}` } });
    });
  }

  async ngOnInit(): Promise<void> {
    this.timer = setInterval(() => this.now.set(Date.now()), 1000);
    try {
      this.show(await this.session.storeOrder(this.id()));
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) this.error.set(err instanceof ApiError && err.status === 404 ? 'No encontramos este pedido.' : errorText(err));
    }
  }

  ngOnDestroy(): void {
    clearInterval(this.timer);
  }

  async pay(): Promise<void> {
    await this.run(async () => {
      const r = await this.session.payStoreOrder(this.id());
      this.show(r.order);
      if (r.action.type === 'simulated') this.gateway.set(true);
      else if (r.action.type === 'redirect') location.assign(r.action.url);
    });
  }

  async simulate(outcome: 'approved' | 'rejected'): Promise<void> {
    await this.run(async () => {
      const o = await this.session.simulateStorePayment(this.id(), outcome);
      // Recién pagado: lo de la bolsa ya se compró. (Abrir un pedido viejo no toca la bolsa actual.)
      if (o.status === 'paid') this.bag.clear();
      this.show(o);
    });
  }

  async cancel(): Promise<void> {
    if (!confirm('¿Cancelar este pedido? Los productos vuelven a la tienda (tu bolsa se mantiene).')) return;
    await this.run(async () => {
      await this.session.cancelStoreOrder(this.id());
      this.show(await this.session.storeOrder(this.id()));
    });
  }

  private show(o: StoreOrder): void {
    this.order.set(o);
    if (o.status === 'paid') this.gateway.set(false);
  }

  private async run(task: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      await task();
    } catch (err) {
      this.error.set(errorText(err));
      if (err instanceof ApiError && (err.code === 'order_expired' || err.code === 'order_cancelled')) this.show(await this.session.storeOrder(this.id()));
    } finally {
      this.busy.set(false);
    }
  }
}

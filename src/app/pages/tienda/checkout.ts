import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { BagService, variantLabel } from '../../core/bag.service';
import { ApiError, DeliveryOptions, SessionService, bs } from '../../core/session.service';
import { IconComponent } from '../../shared/icon.component';

const ORDER_ERRORS: Record<string, string> = {
  out_of_stock: '',
  product_unavailable: 'Uno de los productos ya no está a la venta. Revisa tu bolsa.',
};

/**
 * Checkout de la tienda: entrega (recojo sin costo o envío con costo por ciudad), datos de contacto y resumen.
 * Exige sesión. El servidor recalcula precios y envío; aquí solo se muestran.
 */
@Component({
  selector: 'app-checkout',
  imports: [IconComponent, RouterLink],
  styleUrls: ['../ingresar.css', '../entradas.css', './tienda.css'],
  template: `
    <section class="login shop">
      <div class="login-glow" aria-hidden="true"></div>
      <div class="container checkout">
        <header class="checkout-head">
          <a class="merch-back" routerLink="/tienda/bolsa/"><app-icon name="arrow-left" /> Volver a mi bolsa</a>
          <h1>Finalizar compra</h1>
        </header>

        @if (!bag.lines().length) {
          <div class="merch-empty"><app-icon name="bag" /><p>Tu bolsa está vacía.</p><a class="button button-primary" routerLink="/tienda/">Ver la tienda</a></div>
        } @else {
          <form class="login-card checkout-form" (submit)="send($event)" aria-labelledby="ck-title" novalidate>
            <div class="login-card-head"><h2 id="ck-title">Entrega</h2><p>¿Cómo quieres recibir tu pedido?</p></div>

            <fieldset class="ck-methods">
              <legend class="sr-only">Forma de entrega</legend>
              <label class="ck-method">
                <input type="radio" name="fulfillment" value="pickup" [checked]="method() === 'pickup'" (change)="method.set('pickup')" />
                <span><app-icon name="pin" /><strong>Recojo</strong><small>Sin costo</small></span>
              </label>
              <label class="ck-method">
                <input type="radio" name="fulfillment" value="delivery" [checked]="method() === 'delivery'" (change)="method.set('delivery')" />
                <span><app-icon name="truck" /><strong>Envío a domicilio</strong><small>Desde {{ cheapest() }}</small></span>
              </label>
            </fieldset>

            @if (method() === 'pickup') {
              @if (options(); as o) {
                <p class="login-notice" role="status"><strong>{{ o.pickup.place }}</strong><br />{{ o.pickup.hours }}</p>
              }
            } @else {
              <label class="field">
                <span class="field-label">Ciudad</span>
                <span class="field-box"><app-icon name="pin" />
                  <select name="city" required (change)="city.set($any($event.target).value)">
                    <option value="" disabled [selected]="!city()">Elige tu ciudad</option>
                    @for (c of options()?.cities ?? []; track c.name) {
                      <option [value]="c.name" [selected]="city() === c.name">{{ c.name }} · {{ bs(c.cents) }}</option>
                    }
                  </select>
                  <app-icon class="ck-caret" name="chevron-down" />
                </span>
                @if (cityInfo(); as c) { <small class="field-hint">Llega en {{ c.days }}.</small> }
              </label>
              <label class="field">
                <span class="field-label">Dirección</span>
                <span class="field-box"><app-icon name="pin" /><input name="address" autocomplete="street-address" required minlength="5" maxlength="200" placeholder="Calle, número y zona" /></span>
              </label>
              <label class="field">
                <span class="field-label">Referencia <small class="field-hint">(opcional)</small></span>
                <span class="field-box"><app-icon name="pin" /><input name="reference" maxlength="200" placeholder="Ej. portón negro, frente a la plaza" /></span>
              </label>
            }

            <div class="login-card-head ck-sub"><h2>Contacto</h2><p>Para avisarte cuando tu pedido esté listo.</p></div>
            <label class="field">
              <span class="field-label">{{ method() === 'pickup' ? 'Quién recoge' : 'Quién recibe' }}</span>
              <span class="field-box"><app-icon name="user" /><input name="recipient" autocomplete="name" required minlength="3" maxlength="120" [value]="session.user()?.fullName ?? ''" /></span>
            </label>
            <label class="field">
              <span class="field-label">Celular</span>
              <span class="field-box"><app-icon name="phone" /><input name="phone" type="tel" inputmode="tel" autocomplete="tel" required minlength="6" maxlength="30" pattern="\\+?[0-9 \\(\\)\\-]+" placeholder="+591 7XXXXXXX" [value]="session.user()?.phone ?? ''" /></span>
            </label>

            @if (error()) { <p class="login-notice is-error" role="alert">{{ error() }}</p> }

            <button class="button button-primary login-submit" type="submit" [disabled]="busy() || !options()">
              {{ busy() ? 'Reservando…' : 'Reservar y pagar ' + bs(total()) }} <app-icon name="arrow-right" />
            </button>
            <p class="field-hint shop-hint"><app-icon name="clock" /> Te guardamos los productos {{ options()?.holdMinutes ?? 15 }} minutos mientras pagas.</p>
          </form>

          <aside class="merch-summary checkout-summary" aria-labelledby="ck-sum">
            <h2 id="ck-sum">Tu pedido</h2>
            <ul class="shop-lines">
              @for (l of bag.lines(); track l.variantId) {
                <li><span>{{ l.quantity }} × {{ l.name }}@if (label(l)) { <small> · {{ label(l) }}</small> }</span><span>{{ bs(l.priceCents * l.quantity) }}</span></li>
              }
            </ul>
            <p class="merch-row"><span>Subtotal</span><span>{{ bs(bag.subtotal()) }}</span></p>
            <p class="merch-row"><span>Envío</span><span>{{ method() === 'pickup' ? 'Sin costo' : cityInfo() ? bs(shipping()) : 'Elige la ciudad' }}</span></p>
            <p class="merch-row is-total"><span>Total</span><strong>{{ bs(total()) }}</strong></p>
          </aside>
        }
      </div>
    </section>
  `,
  styles: `
    .checkout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 22rem); align-items: start; gap: clamp(1.5rem, 4vw, 3rem); max-width: 64rem; }
    .checkout-head { grid-column: 1 / -1; display: grid; justify-items: start; gap: .5rem; }
    .checkout-head h1 { font-size: clamp(2.4rem, 5vw, 3.8rem); line-height: .92; text-transform: uppercase; }
    .ck-sub { margin-top: .6rem; padding-top: 1.2rem; border-top: 2px dashed #ffffff2e; }
    .ck-methods { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .7rem; border: 0; margin: 0; padding: 0; }
    .ck-method { position: relative; }
    .ck-method input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
    .ck-method span { display: grid; height: 100%; gap: .2rem; border: 1px solid #ffffff2e; border-radius: 1rem; padding: .9rem 1rem; background: #0a080799; transition: border-color .2s, background-color .2s; }
    .ck-method .icon { width: 1.3rem; height: 1.3rem; margin-bottom: .2rem; color: var(--brand); }
    .ck-method strong { font: 700 1.1rem/1.05 var(--font-heading); text-transform: uppercase; }
    .ck-method small { color: var(--text-soft); font-size: .8rem; }
    .ck-method input:hover + span { border-color: #d979438c; }
    .ck-method input:checked + span { border-color: var(--brand); background: #d979432b; }
    .ck-method input:focus-visible + span { outline: 2px solid var(--brand); outline-offset: 2px; }
    .field-box select { width: 100%; min-height: 3.25rem; border: 1px solid #ffffff21; border-radius: 1rem; padding: .85rem 2.75rem .85rem 2.85rem; background: #0a0807cc; color: #fff; font: inherit; font-size: .95rem; appearance: none; cursor: pointer; }
    .field-box select:focus { border-color: var(--brand); outline: none; box-shadow: 0 0 0 4px #d9794326; }
    .field-box select option { background: #15100c; }
    .field-box > .ck-caret { left: auto; right: 1rem; }
    .checkout-summary .shop-lines small { color: var(--text-soft); }
    @media (max-width: 860px) { .checkout { grid-template-columns: minmax(0, 34rem); justify-content: center; } .checkout-summary { order: -1; } .checkout-head { order: -2; } }
    @media (max-width: 420px) { .ck-methods { grid-template-columns: minmax(0, 1fr); } }
  `,
})
export class CheckoutPage implements OnInit {
  readonly session = inject(SessionService);
  readonly bag = inject(BagService);
  private readonly router = inject(Router);
  readonly bs = bs;
  readonly label = variantLabel;
  readonly options = signal<DeliveryOptions | null>(null);
  readonly method = signal<'pickup' | 'delivery'>('pickup');
  readonly city = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly cityInfo = computed(() => this.options()?.cities.find((c) => c.name === this.city()));
  readonly shipping = computed(() => (this.method() === 'delivery' ? (this.cityInfo()?.cents ?? 0) : 0));
  readonly total = computed(() => this.bag.subtotal() + this.shipping());
  readonly cheapest = computed(() => {
    const cities = this.options()?.cities ?? [];
    return cities.length ? bs(Math.min(...cities.map((c) => c.cents))) : '…';
  });
  /** Una clave por intento: un doble clic o un reintento no crea dos pedidos. */
  private key = crypto.randomUUID();

  constructor() {
    effect(() => {
      if (this.session.restored() && !this.session.user()) void this.router.navigate(['/ingresar/'], { queryParams: { volver: '/tienda/checkout/' }, replaceUrl: true });
    });
  }

  async ngOnInit(): Promise<void> {
    if (!this.session.enabled) return;
    try {
      this.options.set(await this.session.storeDelivery());
    } catch {
      this.error.set('No pudimos cargar las opciones de entrega. Recarga la página.');
    }
  }

  async send(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? '').trim();
    const delivery = this.method() === 'delivery';
    this.busy.set(true);
    this.error.set('');
    try {
      const order = await this.session.createStoreOrder(
        {
          items: this.bag.lines().map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
          fulfillment: this.method(),
          recipient: text('recipient'),
          phone: text('phone'),
          ...(delivery ? { city: this.city(), address: text('address'), reference: text('reference') || undefined } : {}),
        },
        this.key,
      );
      void this.router.navigate(['/tienda/pedido', order.id]);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      this.error.set(err instanceof ApiError ? ORDER_ERRORS[err.code] || err.message : 'Ocurrió un error. Inténtalo de nuevo.');
      if (err instanceof ApiError && err.code === 'out_of_stock') this.error.update((m) => `${m} Ajusta la cantidad en tu bolsa.`);
      this.key = crypto.randomUUID();
    } finally {
      this.busy.set(false);
    }
  }
}

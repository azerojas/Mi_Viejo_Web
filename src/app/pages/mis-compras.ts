import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { img } from '../core/config';
import { eventDate } from '../core/dates';
import { money } from '../core/money';
import { ApiError, MyEnrollment, Order, SessionService, StoreOrder, Ticket, bs } from '../core/session.service';
import { enrollmentArt, saveTicketImage, ticketArt } from '../core/ticket-image';
import { IconComponent } from '../shared/icon.component';
import { TicketQrComponent } from '../shared/ticket-qr.component';

/**
 * Mis compras: todo lo que la persona tiene con Mi Viejo. Inscripciones y entradas con su QR (para guardar como imagen),
 * reservas por pagar y pedidos de la tienda. Los datos de la cuenta se cambian en «Mi cuenta».
 */
@Component({
  selector: 'app-mis-compras',
  imports: [IconComponent, RouterLink, TicketQrComponent],
  styleUrls: ['./ingresar.css', './entradas.css', './cuenta.css'],
  template: `
    <section class="login account">
      <div class="login-glow" aria-hidden="true"></div>
      <div class="container mine">
        <header class="mine-head">
          <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>Mis compras</p>
          <h1>Tus entradas <em>e inscripciones</em></h1>
          <p class="lead">Muestra el QR al ingresar: cada código vale una sola vez. Puedes guardarlo como imagen en tu celular.</p>
        </header>

        @if (error()) { <p class="login-notice is-error" role="alert">{{ error() }}</p> }

        @if (loading()) {
          <p class="account-empty" role="status">Cargando…</p>
        } @else {
          @if (!empty()) {
            <nav class="mine-tabs" aria-label="Secciones">
              @if (toPay()) { <a href="#por-pagar">Por pagar <span>{{ toPay() }}</span></a> }
              <a href="#inscripciones">Inscripciones <span>{{ items().length }}</span></a>
              <a href="#entradas">Entradas <span>{{ tickets().length }}</span></a>
              @if (storeOrders().length) { <a href="#pedidos">Pedidos <span>{{ storeOrders().length }}</span></a> }
            </nav>
          }

          @if (toPay()) {
            <section id="por-pagar" class="login-card account-card" aria-labelledby="pp-title">
              <div class="login-card-head"><h2 id="pp-title">Por pagar</h2><p>Inscripciones y entradas reservadas que aún esperan el pago.</p></div>
              <ul class="account-list">
                @for (it of unpaid(); track it.id) {
                  <li>
                    <div>
                      <strong>{{ it.event.title }}</strong>
                      <small>Inscripción {{ it.ref }} · {{ money(it.amountCents ?? 0, it.currency ?? 'BOB') }}</small>
                    </div>
                    <a class="button button-primary account-pay" [routerLink]="['/inscripcion', it.id]">Pagar</a>
                  </li>
                }
                @for (o of pending(); track o.id) {
                  <li>
                    <div>
                      <strong>{{ o.event.title }}</strong>
                      <small>Reserva {{ o.code }} · {{ bs(o.totalCents) }}</small>
                    </div>
                    <a class="button button-primary account-pay" [routerLink]="['/compra', o.id]">Pagar</a>
                  </li>
                }
              </ul>
            </section>
          }

          <section id="inscripciones" class="login-card account-card" aria-labelledby="ins-title">
            <div class="login-card-head"><h2 id="ins-title">Mis inscripciones</h2><p>Eventos en los que tienes tu cupo.</p></div>
            @if (!items().length) {
              <p class="account-empty">Todavía no te inscribiste en ningún evento.</p>
              <a class="button button-ghost login-submit" routerLink="/eventos/">Ver eventos <app-icon name="arrow-right" /></a>
            } @else {
              <ul class="shop-tickets account-tickets">
                @for (it of items(); track it.id) {
                  <li class="shop-ticket">
                    <app-ticket-qr [code]="it.code ?? ''" [label]="'QR de tu inscripción en ' + it.event.title" />
                    <div>
                      <span>Inscripción{{ it.amountCents ? ' · Pagada ' + money(it.amountCents, it.currency ?? 'BOB') : ' · Gratuita' }}</span>
                      <a [routerLink]="'/eventos/' + it.event.slug + '/'"><strong>{{ it.event.title }}</strong></a>
                      <small>{{ label(it.event.date) }}@if (it.event.time) { · {{ it.event.time }} } · {{ it.event.place }}</small>
                      <div class="mine-actions">
                        <button class="shop-save" type="button" (click)="saveEnrollment(it)"><app-icon name="download" /> Guardar imagen</button>
                        @if (!it.paidAt) {
                          <button type="button" class="account-cancel" (click)="cancel(it)" [disabled]="busy() === it.id">{{ busy() === it.id ? 'Cancelando…' : 'Cancelar' }}</button>
                        }
                      </div>
                    </div>
                  </li>
                }
              </ul>
            }
          </section>

          <section id="entradas" class="login-card account-card" aria-labelledby="ent-title">
            <div class="login-card-head"><h2 id="ent-title">Mis entradas</h2><p>Entradas compradas para los eventos con venta.</p></div>
            @if (!tickets().length) {
              <p class="account-empty">Todavía no compraste entradas.</p>
              <a class="button button-ghost login-submit" routerLink="/eventos/">Ver eventos <app-icon name="arrow-right" /></a>
            } @else {
              <ul class="shop-tickets account-tickets">
                @for (t of tickets(); track t.id) {
                  <li class="shop-ticket" [class.is-used]="t.status === 'used'">
                    <app-ticket-qr [code]="t.code" [label]="'QR de la entrada ' + t.type + ' para ' + t.event.title" />
                    <div>
                      <span>Entrada · {{ t.type }}{{ t.status === 'used' ? ' · Usada' : '' }}</span>
                      <strong>{{ t.event.title }}</strong>
                      <small>{{ label(t.event.date) }} · {{ t.event.place }}</small>
                      <small>Compra {{ t.orderCode }}</small>
                      @if (t.status === 'valid') {
                        <button class="shop-save" type="button" (click)="saveTicket(t)"><app-icon name="download" /> Guardar imagen</button>
                      }
                    </div>
                  </li>
                }
              </ul>
            }
          </section>

          @if (storeOrders().length) {
            <section id="pedidos" class="login-card account-card" aria-labelledby="ped-title">
              <div class="login-card-head"><h2 id="ped-title">Mis pedidos</h2><p>Lo que compraste en la tienda.</p></div>
              <ul class="account-list">
                @for (o of storeOrders(); track o.id) {
                  @let open = o.status === 'pending' && isOpen(o);
                  <li>
                    <div>
                      <a [routerLink]="['/tienda/pedido', o.id]"><strong>Pedido {{ o.code }}</strong></a>
                      <small>{{ units(o) }} · {{ bs(o.totalCents) }} · {{ o.fulfillment === 'pickup' ? 'Recojo' : 'Envío a ' + o.city }}</small>
                      <small>{{ o.status === 'paid' ? 'Pagado' : open ? 'Por pagar' : 'Vencido' }}</small>
                    </div>
                    @if (open) { <a class="button button-primary account-pay" [routerLink]="['/tienda/pedido', o.id]">Pagar</a> }
                  </li>
                }
              </ul>
            </section>
          }
        }
      </div>
    </section>
  `,
  styles: `
    .mine { display: grid; gap: 1.25rem; max-width: 46rem; }
    .mine-head { display: grid; justify-items: start; gap: .9rem; margin-bottom: .5rem; }
    .mine-head h1 { font-size: clamp(2.4rem, 5.5vw, 4rem); line-height: .92; text-transform: uppercase; }
    .mine-tabs { display: flex; flex-wrap: wrap; gap: .5rem; }
    .mine-tabs a { display: inline-flex; min-height: 2.75rem; align-items: center; gap: .5rem; border: 1px solid #ffffff26; border-radius: 999px; padding: .45rem 1.05rem; color: #ffffffd9; font-size: .86rem; font-weight: 700; transition: border-color .2s, background-color .2s; }
    .mine-tabs a:hover { border-color: #d979438c; background: #d979431a; }
    .mine-tabs a:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
    .mine-tabs span { display: inline-grid; min-width: 1.4rem; height: 1.4rem; place-items: center; border-radius: 999px; padding-inline: .35rem; background: #ffffff1a; font-size: .72rem; font-variant-numeric: tabular-nums; }
    .account-card { scroll-margin-top: 6.5rem; }
    .shop-ticket a strong { transition: color .2s; }
    .shop-ticket a:hover strong { color: var(--brand-light); }
    .shop-ticket .mine-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin-top: .2rem; }
    .mine-actions .shop-save { margin-top: 0; }
  `,
})
export class MisComprasPage implements OnInit {
  readonly session = inject(SessionService);
  private readonly router = inject(Router);
  readonly img = img;
  readonly bs = bs;
  readonly money = money;
  readonly items = signal<MyEnrollment[]>([]);
  /** Inscripciones con costo que esperan el pago (cupo reservado). */
  readonly unpaid = signal<MyEnrollment[]>([]);
  readonly tickets = signal<Ticket[]>([]);
  readonly pending = signal<Order[]>([]);
  readonly storeOrders = signal<StoreOrder[]>([]);
  readonly loading = signal(true);
  readonly busy = signal('');
  readonly error = signal('');
  readonly toPay = computed(() => this.pending().length + this.unpaid().length);
  readonly empty = computed(() => !this.items().length && !this.tickets().length && !this.toPay() && !this.storeOrders().length);

  constructor() {
    effect(() => {
      if (this.session.restored() && !this.session.user()) void this.router.navigate(['/ingresar/'], { queryParams: { volver: '/mis-compras/' } });
    });
  }

  async ngOnInit(): Promise<void> {
    if (!this.session.enabled) return;
    try {
      const [items, tickets, orders, storeOrders] = await Promise.all([
        this.session.myEnrollments(), this.session.myTickets(), this.session.myOrders(), this.session.myStoreOrders().catch(() => []),
      ]);
      this.items.set(items.filter((i) => i.status === 'confirmed' && i.code));
      this.unpaid.set(items.filter((i) => i.status === 'pending'));
      this.tickets.set(tickets);
      this.pending.set(orders.filter((o) => o.status === 'pending' && this.isOpen(o)));
      this.storeOrders.set(storeOrders.filter((o) => o.status === 'paid' || (o.status === 'pending' && this.isOpen(o))));
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) this.error.set('No pudimos cargar tus compras e inscripciones. Recarga la página.');
    } finally {
      this.loading.set(false);
    }
  }

  isOpen(o: { expiresAt: string }): boolean {
    return new Date(o.expiresAt).getTime() > Date.now();
  }

  units(o: StoreOrder): string {
    const n = o.items.reduce((sum, i) => sum + i.quantity, 0);
    return n === 1 ? '1 producto' : `${n} productos`;
  }

  label(date: string | null): string {
    return eventDate({ date: date ?? '' }).label;
  }

  async saveEnrollment(it: MyEnrollment): Promise<void> {
    if (it.code) await this.save(() => saveTicketImage(enrollmentArt({ code: it.code!, event: it.event }, this.session.user()?.fullName ?? '')));
  }

  async saveTicket(t: Ticket): Promise<void> {
    await this.save(() => saveTicketImage(ticketArt(t)));
  }

  private async save(task: () => Promise<void>): Promise<void> {
    try {
      await task();
    } catch {
      this.error.set('No pudimos guardar la imagen. Inténtalo de nuevo.');
    }
  }

  async cancel(it: MyEnrollment): Promise<void> {
    if (!confirm(`¿Cancelar tu inscripción en «${it.event.title}»? Liberarás tu cupo y tu QR dejará de valer.`)) return;
    this.busy.set(it.id);
    try {
      await this.session.cancelEnrollment(it.event.slug);
      this.items.update((list) => list.filter((x) => x.id !== it.id));
    } catch (err) {
      this.error.set(err instanceof ApiError ? err.message : 'No pudimos cancelar. Inténtalo de nuevo.');
    } finally {
      this.busy.set('');
    }
  }
}

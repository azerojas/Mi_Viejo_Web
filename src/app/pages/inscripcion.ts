import { Component, OnDestroy, OnInit, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { eventDate } from '../core/dates';
import { money } from '../core/money';
import { ApiError, MyEnrollment, SessionService } from '../core/session.service';
import { enrollmentArt, saveTicketImage } from '../core/ticket-image';
import { IconComponent } from '../shared/icon.component';
import { TicketQrComponent } from '../shared/ticket-qr.component';

const errorText = (err: unknown) => (err instanceof ApiError ? err.message : 'Ocurrió un error. Inténtalo de nuevo.');

/**
 * Pago de una inscripción con costo. El cupo queda reservado unos minutos; al confirmarse el pago aparece el QR
 * y se guarda solo como imagen. Mismo proveedor de pago que las entradas (hoy, la pasarela de prueba).
 */
@Component({
  selector: 'app-inscripcion',
  imports: [IconComponent, RouterLink, TicketQrComponent],
  styleUrls: ['./ingresar.css', './entradas.css'],
  template: `
    <section class="login shop">
      <div class="login-glow" aria-hidden="true"></div>
      <div class="container shop-checkout">
        @if (item(); as it) {
          @if (it.status === 'confirmed' && it.code) {
            <header class="shop-done">
              <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>Inscripción {{ it.ref }}</p>
              <h1>¡Listo! <em>Ya tienes tu cupo</em></h1>
              <p class="lead">Te enviamos la confirmación por correo. Muestra el QR al ingresar: vale una sola vez.</p>
              @if (saved() === 'done') {
                <p class="shop-saved" role="status"><app-icon name="download" /> Guardamos tu QR como imagen en tu dispositivo.</p>
              } @else if (saved() === 'saving') {
                <p class="shop-saved" role="status"><app-icon name="download" /> Guardando tu QR como imagen…</p>
              } @else if (saved() === 'failed') {
                <p class="login-notice is-error" role="alert">No pudimos guardar la imagen. Usa el botón «Guardar imagen».</p>
              }
            </header>
            <ul class="shop-tickets">
              <li class="shop-ticket">
                <app-ticket-qr [code]="it.code" [label]="'QR de tu inscripción en ' + it.event.title" />
                <div>
                  <span>Inscripción{{ it.amountCents ? ' · Pagada ' + money(it.amountCents, it.currency ?? 'BOB') : '' }}</span>
                  <strong>{{ it.event.title }}</strong>
                  <small>{{ label(it.event.date) }} · {{ it.event.place }}</small>
                  <button class="shop-save" type="button" (click)="save(it)"><app-icon name="download" /> Guardar imagen</button>
                </div>
              </li>
            </ul>
            <a class="button button-primary shop-cta" routerLink="/mis-compras/">Ver mis compras <app-icon name="arrow-right" /></a>
          } @else {
            <div class="login-card shop-card">
              <div class="login-card-head">
                <h2>Tu inscripción</h2>
                <p>{{ it.event.title }} · {{ label(it.event.date) }}</p>
              </div>

              <ul class="shop-lines">
                <li><span>Inscripción · 1 persona</span><span>{{ total() }}</span></li>
                <li class="shop-lines-total"><span>Total</span><strong>{{ total() }}</strong></li>
              </ul>

              @if (it.status === 'pending' && left() > 0) {
                <p class="shop-timer" [class.is-urgent]="left() <= 60" role="timer" aria-live="off">
                  <app-icon name="clock" /> Te guardamos el cupo por <strong>{{ clock() }}</strong>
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
                    {{ busy() ? 'Abriendo el pago…' : 'Pagar ' + total() }}
                  </button>
                }
                <button class="shop-link" type="button" (click)="cancel(it)" [disabled]="busy()">Cancelar inscripción</button>
              } @else {
                <p class="login-notice is-error" role="alert">
                  {{ it.status === 'cancelled' ? 'Esta inscripción se canceló o se acabó el tiempo para pagarla, y el cupo se liberó.' : 'Se acabó el tiempo para pagar y el cupo se liberó.' }}
                </p>
                <a class="button button-primary login-submit" routerLink="/ingresar/" [queryParams]="{ evento: it.event.slug }">Inscribirme de nuevo</a>
              }
            </div>
          }
        } @else if (error()) {
          <div class="login-card shop-card">
            <p class="login-notice is-error" role="alert">{{ error() }}</p>
            <a class="button button-ghost login-submit" routerLink="/mis-compras/">Ir a mis compras</a>
          </div>
        } @else {
          <p class="account-empty" role="status">Cargando tu inscripción…</p>
        }
      </div>
    </section>
  `,
})
export class InscripcionPage implements OnInit, OnDestroy {
  readonly id = input('');
  readonly money = money;
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  readonly item = signal<MyEnrollment | null>(null);
  readonly gateway = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly saved = signal<'' | 'saving' | 'done' | 'failed'>('');
  readonly total = computed(() => {
    const it = this.item();
    return it?.amountCents ? money(it.amountCents, it.currency ?? 'BOB') : '';
  });
  private readonly now = signal(Date.now());
  private timer?: ReturnType<typeof setInterval>;
  readonly left = computed(() => {
    const at = this.item()?.expiresAt;
    return at ? Math.max(0, Math.floor((new Date(at).getTime() - this.now()) / 1000)) : 0;
  });
  readonly clock = computed(() => `${Math.floor(this.left() / 60)}:${String(this.left() % 60).padStart(2, '0')}`);

  constructor() {
    effect(() => {
      if (this.session.restored() && !this.session.user()) void this.router.navigate(['/ingresar/'], { queryParams: { volver: `/inscripcion/${this.id()}` } });
    });
  }

  async ngOnInit(): Promise<void> {
    this.timer = setInterval(() => this.now.set(Date.now()), 1000);
    try {
      this.item.set(await this.session.enrollment(this.id()));
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) this.error.set(err instanceof ApiError && err.status === 404 ? 'No encontramos esta inscripción.' : errorText(err));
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
      const r = await this.session.payEnrollment(this.id());
      this.item.set(r.enrollment);
      if (r.action.type === 'simulated') this.gateway.set(true);
      else if (r.action.type === 'redirect') location.assign(r.action.url);
    });
  }

  async simulate(outcome: 'approved' | 'rejected'): Promise<void> {
    await this.run(async () => {
      const it = await this.session.simulateEnrollmentPayment(this.id(), outcome);
      this.item.set(it);
      // Recién pagada: el QR se guarda solo como imagen (abrir una inscripción vieja no descarga nada).
      if (it.status === 'confirmed' && it.code) {
        this.saved.set('saving');
        this.saved.set((await this.save(it)) ? 'done' : 'failed');
      }
    });
  }

  /** Guarda el QR como imagen con diseño. Devuelve si se pudo. */
  async save(it: MyEnrollment): Promise<boolean> {
    if (!it.code) return false;
    try {
      await saveTicketImage(enrollmentArt({ code: it.code, event: it.event }, this.session.user()?.fullName ?? ''));
      return true;
    } catch {
      this.saved.set('failed');
      return false;
    }
  }

  async cancel(it: MyEnrollment): Promise<void> {
    if (!confirm(`¿Cancelar tu inscripción en «${it.event.title}»? El cupo quedará libre para otra persona.`)) return;
    await this.run(async () => {
      await this.session.cancelEnrollment(it.event.slug);
      this.item.set(await this.session.enrollment(this.id()));
    });
  }

  private async run(fn: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      await fn();
    } catch (err) {
      this.error.set(errorText(err));
      // La inscripción pudo vencer o cambiar: se vuelve a leer.
      if (err instanceof ApiError && err.status === 409) this.item.set(await this.session.enrollment(this.id()).catch(() => this.item()));
    } finally {
      this.busy.set(false);
    }
  }
}

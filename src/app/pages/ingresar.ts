import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { img } from '../core/config';
import { ContentService } from '../core/content.service';
import { eventDate } from '../core/dates';
import { feeLabel } from '../core/money';
import { ApiError, SessionService, safeReturn } from '../core/session.service';
import { enrollmentArt, saveTicketImage } from '../core/ticket-image';
import { IconComponent } from '../shared/icon.component';
import { TicketQrComponent } from '../shared/ticket-qr.component';

type Status = 'idle' | 'busy' | 'notice' | 'error' | 'enrolled' | 'already';

/** Mensajes para los códigos de la API al inscribirse. */
const ENROLL_ERRORS: Record<string, string> = {
  event_full: 'Lo sentimos: ya no quedan cupos para este evento.',
  enrollment_closed: 'Las inscripciones para este evento están cerradas.',
  event_past: 'Este evento ya pasó.',
};

/**
 * Ingreso de fraternos y miembros.
 * - `?volver=<ruta>`: tras ingresar vuelve ahí (p. ej. a la compra de entradas que quedó a medias).
 * - `?evento=<id>`: inscripción a un evento; tras ingresar se confirma sola (si tiene costo, se va a pagarla).
 *   Si el evento vende entradas, se va directo a su boletería.
 * Sin API configurada (API_URL vacía) avisa que el acceso aún no está habilitado.
 */
@Component({
  selector: 'app-ingresar',
  imports: [IconComponent, RouterLink, TicketQrComponent],
  styleUrls: ['./ingresar.css', './entradas.css'],
  template: `
    <section class="login">
      <div class="login-glow" aria-hidden="true"></div>
      <div class="container login-layout">
        <div class="login-brand">
          <img class="login-logo" src="/assets/images/logo-transparent.png" alt="" width="1080" height="1080" />
          <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>Mi cuenta</p>
          <h1>Bienvenido de vuelta <em>a la familia</em></h1>
          <p class="lead">Tus entradas, tus inscripciones y todo Mi Viejo en un solo lugar.</p>
        </div>

        <div class="login-card">
          @if (event(); as e) {
            <div class="login-event">
              @if (e.image) { <img [src]="img(e.image)" alt="" /> }
              <div>
                <span>Inscripción a</span>
                <strong>{{ e.title }}</strong>
                <small>{{ date().label }} · {{ e.place }}</small>
                <small>Inscripción {{ fee() || 'gratuita' }}</small>
              </div>
            </div>
          }

          @if (session.user(); as u) {
            <!-- Con sesión: confirmar la inscripción o ir a la cuenta -->
            <div class="login-card-head">
              <h2>Hola, {{ firstName(u.fullName) }}</h2>
              <p>{{ !event() ? 'Ya ingresaste a tu cuenta.' : fee() ? 'Esta inscripción cuesta ' + fee() + '. Te guardamos el cupo unos minutos mientras pagas.' : 'Confirma tu inscripción con un toque.' }}</p>
            </div>
            @switch (status()) {
              @case ('enrolled') { <p class="login-notice is-ok" role="status">¡Listo! Quedaste inscrito en «{{ event()?.title }}». {{ saved() ? 'Guardamos tu QR como imagen en tu dispositivo.' : 'Te enviamos la confirmación por correo.' }}</p> }
              @case ('already') { <p class="login-notice is-ok" role="status">Ya estabas inscrito en «{{ event()?.title }}». Este es tu QR.</p> }
              @case ('error') { <p class="login-notice is-error" role="alert">{{ message() }}</p> }
            }
            @if (code(); as c) {
              <div class="shop-ticket login-qr">
                <app-ticket-qr [code]="c" [label]="'QR de tu inscripción en ' + (event()?.title ?? 'el evento')" />
                <div>
                  <span>Inscripción</span>
                  <strong>{{ event()?.title }}</strong>
                  <small>Muéstralo al ingresar. Vale una sola vez.</small>
                  <button class="shop-save" type="button" (click)="saveQr()"><app-icon name="download" /> Guardar imagen</button>
                </div>
              </div>
            }
            @if (event() && status() !== 'enrolled' && status() !== 'already') {
              <button class="button button-primary login-submit" type="button" (click)="enroll()" [disabled]="status() === 'busy'">
                <app-icon name="ticket" /> {{ status() === 'busy' ? 'Inscribiendo…' : fee() ? 'Inscribirme y pagar ' + fee() : 'Confirmar inscripción' }}
              </button>
            }
            <a class="button button-ghost login-submit" routerLink="/mis-compras/">{{ code() ? 'Ver mis inscripciones' : 'Ir a mis compras' }} <app-icon name="arrow-right" /></a>
          } @else {
            <form class="login-form" (submit)="send($event)" aria-labelledby="login-title">
              <div class="login-card-head">
                <h2 id="login-title">Ingresar</h2>
                <p>{{ event() ? 'Ingresa con tu cuenta para inscribirte.' : back() ? 'Ingresa con tu cuenta para continuar con tu compra.' : 'Usa el correo de tu cuenta.' }}</p>
              </div>

              <label class="field">
                <span class="field-label">Correo electrónico</span>
                <span class="field-box"><app-icon name="mail" /><input name="email" type="email" autocomplete="username" required maxlength="254" placeholder="tucorreo@ejemplo.com" /></span>
              </label>
              <label class="field">
                <span class="field-label">Contraseña</span>
                <span class="field-box"><app-icon name="lock" />
                  <input name="password" [type]="show() ? 'text' : 'password'" autocomplete="current-password" required maxlength="128" placeholder="Tu contraseña" />
                  <button class="field-eye" type="button" (click)="show.set(!show())" [attr.aria-label]="show() ? 'Ocultar contraseña' : 'Mostrar contraseña'" [attr.aria-pressed]="show()">
                    <app-icon [name]="show() ? 'eye-off' : 'eye'" />
                  </button>
                </span>
              </label>

              <div class="login-row">
                @if (session.enabled) {
                  <a class="login-forgot" routerLink="/recuperar/">¿Olvidaste tu contraseña?</a>
                }
              </div>

              @switch (status()) {
                @case ('notice') {
                  <p class="login-notice" role="status">
                    El acceso todavía no está habilitado. Si necesitas algo, escríbenos con el botón de WhatsApp de la esquina.
                  </p>
                }
                @case ('error') { <p class="login-notice is-error" role="alert">{{ message() }}</p> }
              }

              <button class="button button-primary login-submit" type="submit" [disabled]="status() === 'busy'">
                {{ status() === 'busy' ? 'Verificando…' : 'Ingresar' }} <app-icon name="arrow-right" />
              </button>
            </form>
          }

          @if (!session.user()) {
            <p class="login-join">
              ¿No tienes cuenta? <a routerLink="/registro/" [queryParams]="back() ? { volver: back() } : {}">Crea tu cuenta de fraterno</a><br />
              ¿Quieres bailar con nosotros? <a routerLink="/unete/">Únete a la comparsa</a>
            </p>
          }
        </div>
      </div>
    </section>
  `,
})
export class IngresarPage {
  /** Id del evento al que se quiere inscribir (de `?evento=`). */
  readonly evento = input('');
  /** Ruta a la que volver tras ingresar (de `?volver=`). Solo rutas internas. */
  readonly volver = input('');
  readonly back = computed(() => safeReturn(this.volver()));
  readonly img = img;
  readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly site = inject(ContentService);
  readonly event = computed(() => (this.evento() ? this.site.event(this.evento()) : undefined));
  readonly date = computed(() => eventDate({ date: this.event()?.date ?? '' }));
  /** Costo de la inscripción ('' = gratuita). El monto que se cobra lo fija la API. */
  readonly fee = computed(() => feeLabel(this.event()));
  readonly show = signal(false);
  readonly status = signal<Status>('idle');
  readonly message = signal('');
  /** QR de la inscripción recién hecha (o de la que ya existía). */
  readonly code = signal('');
  readonly saved = signal(false);

  constructor() {
    // Con sesión y una compra pendiente, se continúa directamente.
    effect(() => {
      const back = this.back();
      if (back && this.session.user()) void this.router.navigateByUrl(back, { replaceUrl: true });
    });
    // Un evento con venta de entradas no usa la inscripción gratuita: a su boletería.
    effect(() => {
      const id = this.evento();
      if (!id || !this.session.enabled) return;
      void this.session.catalog(id).then((c) => {
        if (c.types.length) void this.router.navigate(['/eventos', id, 'entradas'], { replaceUrl: true });
      }, () => undefined);
    });
  }

  firstName(name: string): string {
    return name.split(' ')[0];
  }

  async send(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity()) return;
    if (!this.session.enabled) {
      this.status.set('notice');
      return;
    }
    const data = new FormData(form);
    this.status.set('busy');
    try {
      await this.session.login(String(data.get('email')), String(data.get('password')));
      // Quien venía de una compra vuelve a ella; quien llegó para inscribirse queda inscrito sin otro clic; si no, a su cuenta.
      const back = this.back();
      if (back) void this.router.navigateByUrl(back);
      else if (this.event()) await this.enroll();
      else void this.router.navigateByUrl('/cuenta/');
    } catch (err) {
      this.fail(err);
    }
  }

  async enroll(): Promise<void> {
    const e = this.event();
    if (!e) return;
    this.status.set('busy');
    try {
      const r = await this.session.enroll(e.id);
      // Con costo: el cupo queda reservado y se va a pagar. El QR aparece al confirmarse el pago.
      if (r.status === 'pending') {
        void this.router.navigate(['/inscripcion', r.id]);
        return;
      }
      this.code.set(r.code ?? '');
      this.status.set(r.created ? 'enrolled' : 'already');
      // Recién inscrito: el QR se guarda solo como imagen en el dispositivo.
      if (r.created) void this.saveQr().then((ok) => this.saved.set(ok));
    } catch (err) {
      this.fail(err, ENROLL_ERRORS);
    }
  }

  /** Guarda el QR como imagen con diseño. Devuelve si se pudo. */
  async saveQr(): Promise<boolean> {
    const e = this.event();
    if (!e || !this.code()) return false;
    try {
      await saveTicketImage(enrollmentArt({ code: this.code(), event: { slug: e.id, title: e.title, date: e.date || null, time: e.time || null, place: e.place } }, this.session.user()?.fullName ?? ''));
      return true;
    } catch {
      return false;
    }
  }

  private fail(err: unknown, codes: Record<string, string> = {}): void {
    this.message.set(err instanceof ApiError ? (codes[err.code] ?? err.message) : 'Ocurrió un error. Inténtalo de nuevo.');
    this.status.set('error');
  }
}

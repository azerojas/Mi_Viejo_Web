import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { img, whatsappLink } from '../core/config';
import { ContentService } from '../core/content.service';
import { eventDate } from '../core/dates';
import { ApiError, SessionService } from '../core/session.service';
import { IconComponent } from '../shared/icon.component';

type Status = 'idle' | 'busy' | 'notice' | 'error' | 'enrolled' | 'already';

/** Mensajes para los códigos de la API al inscribirse. */
const ENROLL_ERRORS: Record<string, string> = {
  event_full: 'Lo sentimos: ya no quedan cupos para este evento.',
  enrollment_closed: 'Las inscripciones para este evento están cerradas.',
  event_past: 'Este evento ya pasó.',
};

/**
 * Acceso de miembros (bailarines y guías). Inscribirse a un evento pasa por aquí: `?evento=<id>` muestra el evento
 * elegido; tras ingresar, la inscripción se confirma sola. Sin API configurada (API_URL vacía) avisa que el acceso
 * aún no está habilitado y ofrece WhatsApp.
 */
@Component({
  selector: 'app-ingresar',
  imports: [IconComponent, RouterLink],
  styleUrl: './ingresar.css',
  template: `
    <section class="login">
      <div class="login-glow" aria-hidden="true"></div>
      <div class="container login-layout">
        <div class="login-brand">
          <img class="login-logo" src="/assets/images/logo-transparent.png" alt="" width="1080" height="1080" />
          <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>Zona de miembros</p>
          <h1>Bienvenido de vuelta <em>a la familia</em></h1>
          <p class="lead">El espacio de los bailarines y guías de Mi Viejo.</p>
        </div>

        <div class="login-card">
          @if (event(); as e) {
            <div class="login-event">
              @if (e.image) { <img [src]="img(e.image)" alt="" /> }
              <div>
                <span>Inscripción a</span>
                <strong>{{ e.title }}</strong>
                <small>{{ date().label }} · {{ e.place }}</small>
              </div>
            </div>
          }

          @if (session.user(); as u) {
            <!-- Con sesión: confirmar la inscripción o ir a la cuenta -->
            <div class="login-card-head">
              <h2>Hola, {{ firstName(u.fullName) }}</h2>
              <p>{{ event() ? 'Confirma tu inscripción con un toque.' : 'Ya ingresaste a tu cuenta.' }}</p>
            </div>
            @switch (status()) {
              @case ('enrolled') { <p class="login-notice is-ok" role="status">¡Listo! Quedaste inscrito en «{{ event()?.title }}». Te enviamos la confirmación por correo.</p> }
              @case ('already') { <p class="login-notice is-ok" role="status">Ya estabas inscrito en «{{ event()?.title }}».</p> }
              @case ('error') { <p class="login-notice is-error" role="alert">{{ message() }}</p> }
            }
            @if (event() && status() !== 'enrolled' && status() !== 'already') {
              <button class="button button-primary login-submit" type="button" (click)="enroll()" [disabled]="status() === 'busy'">
                <app-icon name="ticket" /> {{ status() === 'busy' ? 'Inscribiendo…' : 'Confirmar inscripción' }}
              </button>
            }
            <a class="button button-ghost login-submit" routerLink="/cuenta/">Ir a mi cuenta <app-icon name="arrow-right" /></a>
          } @else {
            <form class="login-form" (submit)="send($event)" aria-labelledby="login-title">
              <div class="login-card-head">
                <h2 id="login-title">Ingresar</h2>
                <p>{{ event() ? 'Ingresa con tu cuenta de miembro para inscribirte.' : 'Usa el correo con el que te uniste a Mi Viejo.' }}</p>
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
                } @else {
                  <a class="login-forgot" [href]="forgot" target="_blank" rel="noopener">¿Olvidaste tu contraseña?</a>
                }
              </div>

              @switch (status()) {
                @case ('notice') {
                  <p class="login-notice" role="status">
                    El acceso de miembros todavía no está habilitado. Si eres parte de Mi Viejo y necesitas algo,
                    <a [href]="help()" target="_blank" rel="noopener">escríbenos por WhatsApp</a>.
                  </p>
                }
                @case ('error') { <p class="login-notice is-error" role="alert">{{ message() }}</p> }
              }

              <button class="button button-primary login-submit" type="submit" [disabled]="status() === 'busy'">
                {{ status() === 'busy' ? 'Verificando…' : 'Ingresar' }} <app-icon name="arrow-right" />
              </button>
            </form>
          }

          @if (!session.user()) { <p class="login-join">¿Aún no eres parte? <a routerLink="/unete/">Únete a la familia</a></p> }
        </div>
      </div>
    </section>
  `,
})
export class IngresarPage {
  /** Id del evento al que se quiere inscribir (de `?evento=`). */
  readonly evento = input('');
  readonly img = img;
  readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly site = inject(ContentService);
  readonly event = computed(() => (this.evento() ? this.site.event(this.evento()) : undefined));
  readonly date = computed(() => eventDate({ date: this.event()?.date ?? '' }));
  readonly show = signal(false);
  readonly status = signal<Status>('idle');
  readonly message = signal('');
  readonly forgot = whatsappLink('Hola, Mi Viejo. Necesito ayuda para ingresar a la zona de miembros.');
  /** Sin acceso habilitado, quien quiere inscribirse a un evento puede pedirlo por WhatsApp con el evento ya nombrado. */
  readonly help = computed(() => { const e = this.event(); return e ? whatsappLink(`Hola, Mi Viejo. Quiero inscribirme en «${e.title}».`) : this.forgot; });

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
      // Quien llegó para inscribirse queda inscrito sin otro clic; si no, va a su cuenta.
      if (this.event()) await this.enroll();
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
      this.status.set(r.created ? 'enrolled' : 'already');
    } catch (err) {
      this.fail(err, ENROLL_ERRORS);
    }
  }

  private fail(err: unknown, codes: Record<string, string> = {}): void {
    this.message.set(err instanceof ApiError ? (codes[err.code] ?? err.message) : 'Ocurrió un error. Inténtalo de nuevo.');
    this.status.set('error');
  }
}

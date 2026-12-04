import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiError, SessionService, safeReturn } from '../core/session.service';
import { IconComponent } from '../shared/icon.component';

/**
 * Crear cuenta de fraterno: para comprar entradas e inscribirse a eventos. La contraseña se crea desde el enlace
 * que llega al correo (así se confirma que el correo es de quien se registra).
 */
@Component({
  selector: 'app-registro',
  imports: [IconComponent, RouterLink],
  styleUrl: './ingresar.css',
  template: `
    <section class="login">
      <div class="login-glow" aria-hidden="true"></div>
      <div class="container login-layout">
        <div class="login-brand">
          <img class="login-logo" src="/assets/images/logo-transparent.png" alt="" width="1080" height="1080" />
          <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>Cuenta de fraterno</p>
          <h1>Vive la fiesta <em>con Mi Viejo</em></h1>
          <p class="lead">Con tu cuenta compras entradas, te inscribes a los eventos y tienes tus QR siempre a mano.</p>
        </div>

        <div class="login-card">
          @if (sent()) {
            <div class="login-card-head">
              <h2>Revisa tu correo</h2>
              <p>Te enviamos un enlace a <strong>{{ email() }}</strong> para confirmar tu cuenta y crear tu contraseña.</p>
            </div>
            <p class="login-notice" role="status">El enlace vence en 24 horas. Si no lo ves, revisa la carpeta de spam o promociones.</p>
            <a class="button button-ghost login-submit" routerLink="/ingresar/" [queryParams]="back() ? { volver: back() } : {}">Ya confirmé: ingresar</a>
          } @else if (!session.enabled) {
            <div class="login-card-head"><h2>Crear cuenta</h2></div>
            <p class="login-notice" role="status">
              El registro todavía no está habilitado. Si quieres entradas o inscribirte, escríbenos con el botón de WhatsApp de la esquina.
            </p>
          } @else {
            <form class="login-form" (submit)="send($event)" aria-labelledby="reg-title">
              <div class="login-card-head">
                <h2 id="reg-title">Crear cuenta</h2>
                <p>Solo te pedimos lo necesario para tus entradas.</p>
              </div>

              <label class="field">
                <span class="field-label">Nombre completo</span>
                <span class="field-box"><app-icon name="user" /><input name="fullName" autocomplete="name" required minlength="3" maxlength="120" placeholder="Como figura en tu carnet" /></span>
              </label>
              <label class="field">
                <span class="field-label">Correo electrónico</span>
                <span class="field-box"><app-icon name="mail" /><input name="email" type="email" autocomplete="email" required maxlength="254" placeholder="tucorreo@ejemplo.com" /></span>
              </label>
              <label class="field">
                <span class="field-label">Celular <small class="field-hint">(opcional)</small></span>
                <span class="field-box"><app-icon name="phone" /><input name="phone" type="tel" autocomplete="tel" inputmode="tel" minlength="6" maxlength="30" pattern="\\+?[0-9 \\(\\)\\-]+" placeholder="+591 7XXXXXXX" /></span>
              </label>
              <!-- Campo trampa contra bots: las personas no lo ven ni lo llenan -->
              <label class="hp" aria-hidden="true">Sitio web <input name="website" tabindex="-1" autocomplete="off" /></label>

              <label class="login-remember">
                <input name="acceptTerms" type="checkbox" required />
                <span>Acepto que Mi Viejo use mis datos para gestionar mis entradas e inscripciones.</span>
              </label>

              @if (error()) { <p class="login-notice is-error" role="alert">{{ error() }}</p> }

              <button class="button button-primary login-submit" type="submit" [disabled]="busy()">
                {{ busy() ? 'Creando…' : 'Crear cuenta' }} <app-icon name="arrow-right" />
              </button>
            </form>
          }

          <p class="login-join">¿Ya tienes cuenta? <a routerLink="/ingresar/" [queryParams]="back() ? { volver: back() } : {}">Ingresa</a></p>
        </div>
      </div>
    </section>
  `,
  styles: `.hp { position: absolute; left: -9999px; width: 1px; height: 1px; overflow: hidden; }`,
})
export class RegistroPage {
  /** Página a la que volver al terminar (de `?volver=`). */
  readonly volver = input('');
  readonly session = inject(SessionService);
  readonly back = computed(() => safeReturn(this.volver()));
  readonly sent = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly email = signal('');

  async send(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const phone = String(data.get('phone') ?? '').trim();
    this.busy.set(true);
    this.error.set('');
    try {
      const email = String(data.get('email')).trim();
      await this.session.register({
        fullName: String(data.get('fullName')),
        email,
        phone: phone || undefined,
        acceptTerms: true,
        returnTo: this.back() ?? undefined,
        website: String(data.get('website') ?? '') || undefined,
      });
      this.email.set(email);
      this.sent.set(true);
    } catch (err) {
      this.error.set(err instanceof ApiError ? err.message : 'Ocurrió un error. Inténtalo de nuevo.');
    } finally {
      this.busy.set(false);
    }
  }
}

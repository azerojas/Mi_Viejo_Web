import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiError, SessionService, safeReturn } from '../core/session.service';
import { IconComponent } from '../shared/icon.component';

type Mode = 'activar' | 'restablecer' | 'confirmar';

const COPY: Record<Mode, { kicker: string; title: string; accent: string; lead: string; head: string }> = {
  activar: { kicker: 'Activa tu cuenta', title: 'Ya eres parte', accent: 'de la familia', lead: 'Tu solicitud fue aprobada. Crea tu contraseña para ingresar.', head: 'Crear contraseña' },
  confirmar: { kicker: 'Confirma tu cuenta', title: 'Bienvenido,', accent: 'fraterno', lead: 'Crea tu contraseña y tu cuenta queda lista para comprar entradas.', head: 'Crear contraseña' },
  restablecer: { kicker: 'Recupera tu acceso', title: 'Nueva', accent: 'contraseña', lead: 'Elige una contraseña nueva para tu cuenta.', head: 'Restablecer' },
};

/** Quita el token de la barra de direcciones apenas se lee: no queda en el historial ni viaja como Referer. */
function takeToken(token: string): string {
  if (token) history.replaceState(history.state, '', location.pathname);
  return token;
}

/** Crear contraseña (invitación o registro de fraterno) o restablecerla. Todas llegan por correo con un enlace de un solo uso. */
@Component({
  selector: 'app-clave',
  imports: [IconComponent, RouterLink],
  styleUrl: './ingresar.css',
  template: `
    @let c = copy();
    <section class="login">
      <div class="login-glow" aria-hidden="true"></div>
      <div class="container login-layout">
        <div class="login-brand">
          <img class="login-logo" src="/assets/images/logo-transparent.png" alt="" width="1080" height="1080" />
          <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>{{ c.kicker }}</p>
          <h1>{{ c.title }} <em>{{ c.accent }}</em></h1>
          <p class="lead">{{ c.lead }}</p>
        </div>

        <div class="login-card">
          @if (!secret) {
            <p class="login-notice is-error" role="alert">El enlace no es válido. Ábrelo desde el correo que te enviamos o pide uno nuevo.</p>
            @switch (mode()) {
              @case ('activar') { <a class="button button-ghost login-submit" routerLink="/ingresar/">Ir a ingresar</a> }
              @case ('confirmar') { <a class="button button-ghost login-submit" routerLink="/registro/">Pedir un enlace nuevo</a> }
              @default { <a class="button button-ghost login-submit" routerLink="/recuperar/">Pedir un enlace nuevo</a> }
            }
          } @else if (status() === 'done') {
            <p class="login-notice is-ok" role="status">Listo: tu nueva contraseña quedó guardada.</p>
            <a class="button button-primary login-submit" routerLink="/ingresar/">Ingresar <app-icon name="arrow-right" /></a>
          } @else {
            <form class="login-form" (submit)="send($event)">
              <div class="login-card-head"><h2>{{ c.head }}</h2><p>Usa al menos 10 caracteres. Una frase fácil de recordar es más segura que una palabra corta.</p></div>
              <label class="field">
                <span class="field-label">Contraseña nueva</span>
                <span class="field-box"><app-icon name="lock" /><input name="password" type="password" autocomplete="new-password" required minlength="10" maxlength="128" /></span>
              </label>
              <label class="field">
                <span class="field-label">Repite la contraseña</span>
                <span class="field-box"><app-icon name="lock" /><input name="confirm" type="password" autocomplete="new-password" required minlength="10" maxlength="128" /></span>
              </label>
              @if (status() === 'error') { <p class="login-notice is-error" role="alert">{{ message() }}</p> }
              <button class="button button-primary login-submit" type="submit" [disabled]="status() === 'busy'">{{ status() === 'busy' ? 'Guardando…' : 'Guardar contraseña' }}</button>
            </form>
          }
        </div>
      </div>
    </section>
  `,
})
export class ClavePage implements OnInit {
  readonly mode = input<Mode>('activar');
  readonly token = input('');
  /** Página a la que volver tras confirmar (p. ej. la compra que se dejó a medias). */
  readonly volver = input('');
  readonly copy = computed(() => COPY[this.mode()]);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  readonly status = signal<'idle' | 'busy' | 'error' | 'done'>('idle');
  readonly message = signal('');
  secret = '';

  private back = '';

  ngOnInit(): void {
    this.back = this.volver();
    this.secret = takeToken(this.token());
  }

  async send(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const password = String(data.get('password'));
    if (password !== data.get('confirm')) return this.fail('Las contraseñas no coinciden.');
    this.status.set('busy');
    try {
      if (this.mode() === 'activar') {
        await this.session.acceptInvite(this.secret, password);
        void this.router.navigateByUrl('/cuenta/');
      } else if (this.mode() === 'confirmar') {
        await this.session.verifyEmail(this.secret, password);
        void this.router.navigateByUrl(safeReturn(this.back) ?? '/cuenta/');
      } else {
        await this.session.resetPassword(this.secret, password);
        this.status.set('done');
      }
    } catch (err) {
      this.fail(err instanceof ApiError ? err.message : 'Ocurrió un error. Inténtalo de nuevo.');
    }
  }

  private fail(message: string): void {
    this.message.set(message);
    this.status.set('error');
  }
}

/** Pedir el enlace de recuperación. La respuesta es siempre la misma, exista o no la cuenta. */
@Component({
  selector: 'app-recuperar',
  imports: [IconComponent, RouterLink],
  styleUrl: './ingresar.css',
  template: `
    <section class="login">
      <div class="login-glow" aria-hidden="true"></div>
      <div class="container login-layout">
        <div class="login-brand">
          <img class="login-logo" src="/assets/images/logo-transparent.png" alt="" width="1080" height="1080" />
          <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>Recupera tu acceso</p>
          <h1>¿Olvidaste tu <em>contraseña?</em></h1>
          <p class="lead">Te enviamos un enlace para crear una nueva.</p>
        </div>
        <div class="login-card">
          @if (sent()) {
            <p class="login-notice is-ok" role="status">Si el correo está registrado, te enviamos un enlace. Revisa también la carpeta de spam. El enlace vence en 1 hora.</p>
            <a class="button button-ghost login-submit" routerLink="/ingresar/">Volver a ingresar</a>
          } @else {
            <form class="login-form" (submit)="send($event)">
              <div class="login-card-head"><h2>Recuperar</h2><p>Escribe el correo de tu cuenta.</p></div>
              <label class="field">
                <span class="field-label">Correo electrónico</span>
                <span class="field-box"><app-icon name="mail" /><input name="email" type="email" autocomplete="email" required maxlength="254" /></span>
              </label>
              @if (error()) { <p class="login-notice is-error" role="alert">{{ error() }}</p> }
              <button class="button button-primary login-submit" type="submit" [disabled]="busy()">{{ busy() ? 'Enviando…' : 'Enviar enlace' }}</button>
            </form>
          }
        </div>
      </div>
    </section>
  `,
})
export class RecuperarPage {
  private readonly session = inject(SessionService);
  readonly sent = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');

  async send(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity()) return;
    this.busy.set(true);
    try {
      await this.session.forgotPassword(String(new FormData(form).get('email')));
      this.sent.set(true);
    } catch (err) {
      this.error.set(err instanceof ApiError ? err.message : 'Ocurrió un error. Inténtalo de nuevo.');
    } finally {
      this.busy.set(false);
    }
  }
}

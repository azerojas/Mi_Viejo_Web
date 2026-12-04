import { Component, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiError, SessionService } from '../core/session.service';
import { IconComponent } from '../shared/icon.component';

type State = { status: 'idle' | 'busy' | 'ok' | 'error'; message: string };
const idle: State = { status: 'idle', message: '' };
const ROLE: Record<string, string> = { fraterno: 'Fraterno', admin: 'Administración', member: 'Miembro', guide: 'Guía de bloque' };

/**
 * Mi cuenta: solo los datos de la persona (nombre y celular), la contraseña y cerrar sesión.
 * Las inscripciones, entradas y pedidos están en «Mis compras». El correo, la filial y la fila los cambia Mi Viejo.
 */
@Component({
  selector: 'app-cuenta',
  imports: [IconComponent, RouterLink],
  styleUrls: ['./ingresar.css', './cuenta.css'],
  template: `
    <section class="login account">
      <div class="login-glow" aria-hidden="true"></div>
      <div class="container account-layout">
        @if (session.user(); as u) {
          <header class="account-head">
            <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>Mi cuenta</p>
            <h1>Hola, <em>{{ u.fullName.split(' ')[0] }}</em></h1>
            <ul class="account-facts">
              <li><app-icon name="mail" />{{ u.email }}</li>
              <li><app-icon name="user" />{{ role() }}</li>
              @if (u.branch) { <li><app-icon name="pin" />{{ u.branch }}</li> }
              @if (u.row) { <li><app-icon name="user" />Fila {{ u.row }}</li> }
            </ul>
            <a class="account-mine" routerLink="/mis-compras/">
              <app-icon name="ticket" />
              <span><strong>Mis compras</strong><small>Inscripciones, entradas con su QR y pedidos de la tienda</small></span>
              <app-icon name="arrow-right" />
            </a>
            <button class="button button-ghost" type="button" (click)="logout()">Cerrar sesión</button>
          </header>

          <div class="account-stack">
            <form class="login-card account-card" (submit)="saveProfile($event)" aria-labelledby="pf-title">
              <div class="login-card-head"><h2 id="pf-title">Mis datos</h2><p>Así te veremos en tus entradas, inscripciones y pedidos.</p></div>
              <label class="field">
                <span class="field-label">Nombre completo</span>
                <span class="field-box"><app-icon name="user" /><input name="fullName" autocomplete="name" required minlength="3" maxlength="120" [value]="u.fullName" /></span>
              </label>
              <label class="field">
                <span class="field-label">Celular <small class="field-hint">(opcional)</small></span>
                <span class="field-box"><app-icon name="phone" /><input name="phone" type="tel" inputmode="tel" autocomplete="tel" minlength="6" maxlength="30" pattern="\\+?[0-9 \\(\\)\\-]+" placeholder="+591 7XXXXXXX" [value]="u.phone ?? ''" /></span>
              </label>
              <div class="field">
                <span class="field-label">Correo electrónico</span>
                <span class="field-box"><app-icon name="mail" /><input [value]="u.email" readonly aria-readonly="true" aria-describedby="mail-hint" /></span>
                <small id="mail-hint" class="field-hint">Para cambiar tu correo, escríbenos por WhatsApp.</small>
              </div>
              @if (profile().status === 'ok' || profile().status === 'error') {
                <p class="login-notice" [class.is-ok]="profile().status === 'ok'" [class.is-error]="profile().status === 'error'" [attr.role]="profile().status === 'error' ? 'alert' : 'status'">{{ profile().message }}</p>
              }
              <button class="button button-primary login-submit" type="submit" [disabled]="profile().status === 'busy'">{{ profile().status === 'busy' ? 'Guardando…' : 'Guardar cambios' }}</button>
            </form>

            <form class="login-card account-card" (submit)="savePassword($event)" aria-labelledby="pw-title">
              <div class="login-card-head"><h2 id="pw-title">Contraseña</h2><p>Al cambiarla se cierran tus sesiones en otros dispositivos.</p></div>
              <label class="field">
                <span class="field-label">Contraseña actual</span>
                <span class="field-box"><app-icon name="lock" /><input name="current" type="password" autocomplete="current-password" required maxlength="128" /></span>
              </label>
              <label class="field">
                <span class="field-label">Nueva contraseña <small class="field-hint">(mínimo 10 caracteres)</small></span>
                <span class="field-box"><app-icon name="lock" /><input name="next" type="password" autocomplete="new-password" required minlength="10" maxlength="128" /></span>
              </label>
              <label class="field">
                <span class="field-label">Repite la nueva contraseña</span>
                <span class="field-box"><app-icon name="lock" /><input name="confirm" type="password" autocomplete="new-password" required minlength="10" maxlength="128" /></span>
              </label>
              @if (pass().status === 'ok' || pass().status === 'error') {
                <p class="login-notice" [class.is-ok]="pass().status === 'ok'" [class.is-error]="pass().status === 'error'" [attr.role]="pass().status === 'error' ? 'alert' : 'status'">{{ pass().message }}</p>
              }
              <button class="button button-ghost login-submit" type="submit" [disabled]="pass().status === 'busy'">{{ pass().status === 'busy' ? 'Cambiando…' : 'Cambiar contraseña' }}</button>
            </form>
          </div>
        }
      </div>
    </section>
  `,
})
export class CuentaPage {
  readonly session = inject(SessionService);
  private readonly router = inject(Router);
  readonly profile = signal<State>(idle);
  readonly pass = signal<State>(idle);
  readonly role = computed(() => ROLE[this.session.user()?.role ?? ''] ?? '');

  constructor() {
    // Sin sesión (o sin API) no hay cuenta que mostrar: a ingresar.
    effect(() => {
      if (this.session.restored() && !this.session.user()) void this.router.navigateByUrl('/ingresar/');
    });
  }

  async saveProfile(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const phone = String(data.get('phone') ?? '').trim();
    this.profile.set({ status: 'busy', message: '' });
    try {
      await this.session.updateProfile({ fullName: String(data.get('fullName')).trim(), phone: phone || null });
      this.profile.set({ status: 'ok', message: 'Guardamos tus datos.' });
    } catch (err) {
      this.profile.set({ status: 'error', message: err instanceof ApiError ? err.message : 'No pudimos guardar. Inténtalo de nuevo.' });
    }
  }

  async savePassword(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const next = String(data.get('next'));
    if (next !== data.get('confirm')) {
      this.pass.set({ status: 'error', message: 'Las contraseñas nuevas no coinciden.' });
      return;
    }
    this.pass.set({ status: 'busy', message: '' });
    try {
      await this.session.changePassword(String(data.get('current')), next);
      form.reset();
      this.pass.set({ status: 'ok', message: 'Listo: tu contraseña cambió.' });
    } catch (err) {
      this.pass.set({ status: 'error', message: err instanceof ApiError ? err.message : 'No pudimos cambiar la contraseña. Inténtalo de nuevo.' });
    }
  }

  /** Primero se sale de la página (si no, al quedar sin sesión redirigiría a «Ingresar»). */
  async logout(): Promise<void> {
    await this.router.navigateByUrl('/');
    await this.session.logout();
  }
}

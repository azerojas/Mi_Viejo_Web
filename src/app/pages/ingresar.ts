import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { img, whatsappLink } from '../core/config';
import { ContentService } from '../core/content.service';
import { eventDate } from '../core/dates';
import { IconComponent } from '../shared/icon.component';

type Status = 'idle' | 'checking' | 'notice';

/**
 * Acceso de miembros (bailarines y guías). Inscribirse a un evento pasa por aquí: `?evento=<id>` muestra
 * el evento elegido sobre la tarjeta. Por ahora es solo la interfaz: el sitio es estático y no tiene
 * servidor de cuentas, así que al enviar se avisa con honestidad que el acceso aún no está habilitado.
 * Para activarlo hace falta un servicio de autenticación (p. ej. Firebase Auth o Supabase).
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

        <form class="login-card" (submit)="send($event)" aria-labelledby="login-title">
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
          <div class="login-card-head">
            <h2 id="login-title">Ingresar</h2>
            <p>{{ event() ? 'Ingresa con tu cuenta de miembro para inscribirte.' : 'Usa el correo con el que te uniste a Mi Viejo.' }}</p>
          </div>

          <label class="field">
            <span class="field-label">Correo electrónico</span>
            <span class="field-box"><app-icon name="mail" /><input name="email" type="email" autocomplete="username" required placeholder="tucorreo@ejemplo.com" /></span>
          </label>
          <label class="field">
            <span class="field-label">Contraseña</span>
            <span class="field-box"><app-icon name="lock" />
              <input name="password" [type]="show() ? 'text' : 'password'" autocomplete="current-password" required minlength="6" placeholder="Tu contraseña" />
              <button class="field-eye" type="button" (click)="show.set(!show())" [attr.aria-label]="show() ? 'Ocultar contraseña' : 'Mostrar contraseña'" [attr.aria-pressed]="show()">
                <app-icon [name]="show() ? 'eye-off' : 'eye'" />
              </button>
            </span>
          </label>

          <div class="login-row">
            <label class="login-remember"><input type="checkbox" name="remember" /> Recordarme</label>
            <a class="login-forgot" [href]="forgot" target="_blank" rel="noopener">¿Olvidaste tu contraseña?</a>
          </div>

          @if (status() === 'notice') {
            <p class="login-notice" role="status">
              El acceso de miembros todavía no está habilitado. Si eres parte de Mi Viejo y necesitas algo,
              <a [href]="help()" target="_blank" rel="noopener">escríbenos por WhatsApp</a>.
            </p>
          }

          <button class="button button-primary login-submit" type="submit" [disabled]="status() === 'checking'">
            {{ status() === 'checking' ? 'Verificando…' : 'Ingresar' }} <app-icon name="arrow-right" />
          </button>

          <p class="login-join">¿Aún no eres parte? <a routerLink="/unete/">Únete a la familia</a></p>
        </form>
      </div>
    </section>
  `,
})
export class IngresarPage {
  /** Id del evento al que se quiere inscribir (de `?evento=`). */
  readonly evento = input('');
  readonly img = img;
  private readonly site = inject(ContentService);
  readonly event = computed(() => (this.evento() ? this.site.event(this.evento()) : undefined));
  readonly date = computed(() => eventDate({ date: this.event()?.date ?? '' }));
  readonly show = signal(false);
  readonly status = signal<Status>('idle');
  readonly forgot = whatsappLink('Hola, Mi Viejo. Necesito ayuda para ingresar a la zona de miembros.');
  /** Sin acceso habilitado, quien quiere inscribirse a un evento puede pedirlo por WhatsApp con el evento ya nombrado. */
  readonly help = computed(() => { const e = this.event(); return e ? whatsappLink(`Hola, Mi Viejo. Quiero inscribirme en «${e.title}».`) : this.forgot; });

  send(event: SubmitEvent): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity()) return;
    this.status.set('checking');
    setTimeout(() => this.status.set('notice'), 600);
  }
}

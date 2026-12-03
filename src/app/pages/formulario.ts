import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { WEB3FORMS_KEY, whatsappLink } from '../core/config';
import { ContentService } from '../core/content.service';
import { ApiError, SessionService } from '../core/session.service';
import { IconComponent } from '../shared/icon.component';
import { PageHeroComponent } from '../shared/page-hero.component';

type Status = 'idle' | 'sending' | 'error';

/** Textos del formulario de inscripción. */
const COPY = {
  hero: { title: 'Únete a', accent: 'la familia', subtitle: 'Sé parte de esta gran familia.' },
  kicker: 'Forma parte de Mi Viejo',
  text: 'Completa el formulario para unirte a Caporales Mi Viejo. No necesitas experiencia previa: te contactaremos para contarte cómo empezar.',
  subject: 'Solicitud para unirse a Caporales Mi Viejo',
  submit: 'Enviar solicitud',
  whatsapp: 'Hola, Mi Viejo. Quiero unirme a la agrupación y tengo una consulta:',
} as const;

/** Pasos del proceso que se muestran junto al formulario. */
const STEPS = [
  { title: 'Envía tu solicitud', text: 'Cuéntanos quién eres y desde qué ciudad quieres bailar.' },
  { title: 'Te contactamos', text: 'Revisamos tu solicitud y te escribimos con los detalles.' },
  { title: 'Súmate a los ensayos', text: 'Conoces a tu fila y empiezas a bailar con nosotros.' },
] as const;

const EXPERIENCE = ['Ninguna', 'Menos de un año', 'Un año o más'] as const;
const MESSAGE_MAX = 1500;

@Component({
  selector: 'app-formulario',
  styleUrl: './formulario.css',
  imports: [IconComponent, PageHeroComponent],
  template: `
    @let c = copy;
    <app-page-hero kicker="Únete" [title]="c.hero.title" [accent]="c.hero.accent" [subtitle]="c.hero.subtitle" />
    <section class="section join">
      <div class="container join-layout">
        <aside class="join-aside">
          <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>{{ c.kicker }}</p>
          <h2>Tu primer paso <em>a la familia</em></h2>
          <p class="lead">{{ c.text }}</p>

          <ol class="join-steps">
            @for (s of steps; track s.title; let i = $index) {
              <li><span class="join-step-n" aria-hidden="true">{{ i + 1 }}</span><div><strong>{{ s.title }}</strong><p>{{ s.text }}</p></div></li>
            }
          </ol>

          <div class="join-wa">
            <span class="join-wa-icon" aria-hidden="true"><app-icon name="whatsapp" /></span>
            <div>
              <strong>¿Tienes dudas antes de inscribirte?</strong>
              <p>Pregúntanos lo que quieras por WhatsApp.</p>
            </div>
            <a class="button button-wa" [href]="wa" target="_blank" rel="noopener"><app-icon name="whatsapp" /> Escríbenos</a>
          </div>
        </aside>

        <form class="join-form" (submit)="send($event)" (input)="track($event)" (change)="track($event)">
          <div class="join-progress" aria-hidden="true">
            <span>Solicitud</span><span class="join-progress-n">{{ done() }} / {{ total }}</span>
            <i><b [style.width.%]="done() / total * 100"></b></i>
          </div>

          <fieldset>
            <legend><span>01</span> Tus datos</legend>
            <label class="field">
              <span class="field-label">Nombre completo</span>
              <span class="field-box"><app-icon name="user" /><input name="name" autocomplete="name" required minlength="3" maxlength="80" placeholder="Ej.: María Quispe" /></span>
            </label>
            <div class="field-row">
              <label class="field">
                <span class="field-label">Correo electrónico</span>
                <span class="field-box"><app-icon name="mail" /><input name="email" type="email" autocomplete="email" required maxlength="120" placeholder="tucorreo@ejemplo.com" /></span>
              </label>
              <label class="field">
                <span class="field-label">Teléfono o WhatsApp</span>
                <span class="field-box"><app-icon name="phone" /><input name="phone" type="tel" autocomplete="tel" required inputmode="tel" placeholder="7XXXXXXX" /></span>
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend><span>02</span> Tu baile</legend>
            <label class="field">
              <span class="field-label">Ciudad o filial</span>
              <span class="field-box field-select"><app-icon name="pin" />
                <select name="filial" required><option value="">Selecciona tu ciudad</option>@for (city of branches; track city) { <option>{{ city }}</option> }</select>
                <app-icon class="field-caret" name="chevron-down" />
              </span>
            </label>
            <div class="field">
              <span class="field-label" id="exp-label">Experiencia en danza</span>
              <div class="chips" role="radiogroup" aria-labelledby="exp-label">
                @for (o of experience; track o) {
                  <label class="chip-opt"><input type="radio" name="experiencia" [value]="o" required /><span>{{ o }}</span></label>
                }
              </div>
            </div>
            @if (rows.length) {
              <div class="field">
                <span class="field-label" id="row-label">Fila que te interesa <small>(opcional)</small></span>
                <div class="chips" role="radiogroup" aria-labelledby="row-label">
                  @for (r of rows; track r.name) {
                    <label class="chip-opt"><input type="radio" name="fila" [value]="r.name" /><span>{{ r.name }}</span></label>
                  }
                  <label class="chip-opt"><input type="radio" name="fila" value="Aún no sé" /><span>Aún no sé</span></label>
                </div>
              </div>
            }
          </fieldset>

          <!-- Campo trampa: invisible para personas; los bots lo llenan y su envío se descarta. -->
          <label class="hp" aria-hidden="true">Sitio web<input name="website" tabindex="-1" autocomplete="off" /></label>

          <fieldset>
            <legend><span>03</span> Cuéntanos más</legend>
            <label class="field">
              <span class="field-label">Mensaje <small>(opcional)</small></span>
              <textarea name="message" rows="4" [attr.maxlength]="messageMax" placeholder="¿Por qué quieres bailar con nosotros?"></textarea>
              <span class="field-count" aria-live="polite">{{ chars() }} / {{ messageMax }}</span>
            </label>
            <label class="consent"><input type="checkbox" name="consentimiento" required /><span>Autorizo el uso de mis datos para responder esta solicitud.</span></label>
          </fieldset>

          @if (status() === 'error') { <p class="form-error" role="alert">{{ error() }}</p> }
          <div class="join-submit">
            <button class="button button-primary" type="submit" [disabled]="status() === 'sending'">
              {{ status() === 'sending' ? 'Enviando…' : c.submit }} <app-icon name="arrow-right" />
            </button>
            <a class="join-submit-wa" [href]="wa" target="_blank" rel="noopener"><app-icon name="whatsapp" /> o pregúntanos por WhatsApp</a>
          </div>
        </form>
      </div>
    </section>
  `,
})
export class FormularioPage {
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  private readonly content = inject(ContentService).content();
  readonly copy = COPY;
  readonly steps = STEPS;
  readonly experience = EXPERIENCE;
  readonly messageMax = MESSAGE_MAX;
  readonly branches = this.content.filiales;
  readonly rows = this.content.filas;
  readonly wa = whatsappLink(COPY.whatsapp);
  /** Campos obligatorios: nombre, correo, teléfono, filial, experiencia y consentimiento. */
  readonly total = 6;
  readonly done = signal(0);
  readonly chars = signal(0);
  readonly status = signal<Status>('idle');
  readonly error = signal('');

  /** Cuenta los campos obligatorios ya válidos para la barra de avance. */
  track(event: Event): void {
    const form = event.currentTarget as HTMLFormElement;
    const names = ['name', 'email', 'phone', 'filial', 'consentimiento'];
    let n = names.filter((name) => (form.elements.namedItem(name) as HTMLInputElement | null)?.validity.valid).length;
    if (form.querySelector('input[name="experiencia"]:checked')) n++;
    this.done.set(n);
    const msg = form.elements.namedItem('message') as HTMLTextAreaElement | null;
    this.chars.set(msg?.value.length ?? 0);
  }

  async send(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity()) return;
    if (this.session.enabled) return this.sendToApi(form);
    if (!WEB3FORMS_KEY) {
      this.fail('El formulario todavía no está habilitado. Mientras tanto, escríbenos por WhatsApp o por nuestras redes sociales.');
      return;
    }
    const data = new FormData(form);
    data.set('access_key', WEB3FORMS_KEY);
    data.set('subject', COPY.subject);

    this.status.set('sending');
    try {
      const response = await fetch('https://api.web3forms.com/submit', { method: 'POST', body: data, headers: { Accept: 'application/json' } });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message);
      void this.router.navigateByUrl('/gracias/');
    } catch {
      this.fail('No pudimos enviar tu mensaje. Revisa tu conexión e inténtalo nuevamente.');
    }
  }

  /** Con backend propio: JSON a /join-requests (validado y con límite de envíos en el servidor). */
  private async sendToApi(form: HTMLFormElement): Promise<void> {
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
    this.status.set('sending');
    try {
      await this.session.submitJoin({ ...data, consentimiento: data['consentimiento'] === 'on', fila: data['fila'] || undefined, message: data['message'] || undefined });
      void this.router.navigateByUrl('/gracias/');
    } catch (err) {
      this.fail(err instanceof ApiError && err.status !== 0 ? err.message : 'No pudimos enviar tu solicitud. Revisa tu conexión e inténtalo nuevamente.');
    }
  }

  private fail(message: string): void {
    this.error.set(message);
    this.status.set('error');
  }
}

import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { WEB3FORMS_KEY } from '../core/config';
import { ContentService } from '../core/content.service';
import { IconComponent } from '../shared/icon.component';
import { PageHeroComponent } from '../shared/page-hero.component';

type Status = 'idle' | 'sending' | 'error';

/** Textos del formulario de inscripción. */
const COPY = {
  hero: { title: 'Únete a', accent: 'la familia', subtitle: 'Sé parte de esta gran familia.', image: 'about-row-juveniles.jpg' },
  kicker: 'Inscripción abierta · Corso de Corsos',
  text: 'Completa el formulario para solicitar tu inscripción al Corso de Corsos en Cochabamba. Publicaremos la fecha y los detalles de participación pronto.',
  subject: 'Inscripción al Corso de Corsos',
  submit: 'Enviar inscripción',
  event: 'Corso de Corsos, Cochabamba',
} as const;

@Component({
  selector: 'app-formulario',
  styleUrl: './formulario.css',
  imports: [IconComponent, PageHeroComponent],
  template: `
    @let c = copy;
    <app-page-hero [title]="c.hero.title" [accent]="c.hero.accent" [subtitle]="c.hero.subtitle" [image]="c.hero.image" />
    <section class="section">
      <div class="container form-layout">
        <div class="form-aside">
          <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>{{ c.kicker }}</p>
          <p class="lead">{{ c.text }}</p>
          <iframe class="map" title="Mapa de Bolivia" loading="lazy" src="https://www.google.com/maps?q=Bolivia&amp;z=5&amp;output=embed"></iframe>
        </div>

        <form class="card form" (submit)="send($event)">
          <label>Nombre completo<input name="name" autocomplete="name" required minlength="3" maxlength="80" /></label>
          <label>Correo electrónico<input name="email" type="email" autocomplete="email" required maxlength="120" /></label>
          <label>Teléfono<input name="phone" type="tel" autocomplete="tel" required /></label>
            <div class="form-row">
              <label>Ciudad o filial
                <select name="filial" required><option value="">Selecciona una opción</option>@for (city of branches; track city) { <option>{{ city }}</option> }</select>
              </label>
              <label>Experiencia en danza
                <select name="experiencia" required><option value="">Selecciona una opción</option><option>Ninguna</option><option>Menos de un año</option><option>Un año o más</option></select>
              </label>
            </div>
          <label>Mensaje<textarea name="message" rows="5" maxlength="1500"></textarea></label>
          <label class="consent"><input type="checkbox" name="consentimiento" required />Autorizo el uso de mis datos para responder esta solicitud.</label>
          @if (status() === 'error') { <p class="form-error" role="alert">{{ error() }}</p> }
          <button class="button button-primary" type="submit" [disabled]="status() === 'sending'">
            {{ status() === 'sending' ? 'Enviando…' : c.submit }} <app-icon name="arrow-right" />
          </button>
        </form>
      </div>
    </section>
  `,
})
export class FormularioPage {
  private readonly router = inject(Router);
  readonly copy = COPY;
  readonly branches = inject(ContentService).content().filiales;
  readonly status = signal<Status>('idle');
  readonly error = signal('');

  async send(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity()) return;
    if (!WEB3FORMS_KEY) {
      this.fail('El formulario todavía no está habilitado. Mientras tanto, contáctanos por nuestras redes sociales.');
      return;
    }
    const data = new FormData(form);
    data.set('access_key', WEB3FORMS_KEY);
    data.set('subject', COPY.subject);
    data.set('event', COPY.event);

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

  private fail(message: string): void {
    this.error.set(message);
    this.status.set('error');
  }
}

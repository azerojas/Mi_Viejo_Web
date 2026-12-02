import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Pantalla simple para "Gracias" y "Página no encontrada". */
@Component({
  selector: 'app-message',
  imports: [RouterLink],
  template: `
    <section class="message">
      <div class="container message-inner">
        <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>{{ kicker() }}</p>
        <h1>{{ title() }}</h1>
        <p class="lead">{{ text() }}</p>
        <div class="actions"><a class="button button-primary" routerLink="/">Volver al inicio</a><a class="button button-ghost" routerLink="/eventos/">Ver agenda</a></div>
      </div>
    </section>
  `,
})
export class MessagePage {
  readonly code = input('404');
  readonly kicker = input('Caporales Mi Viejo');
  readonly title = input('No encontramos esta página');
  readonly text = input('Es posible que el enlace haya cambiado. Te invitamos a seguir recorriendo el sitio.');
}

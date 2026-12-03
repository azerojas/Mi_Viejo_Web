import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { whatsappLink } from '../core/config';
import { IconComponent } from './icon.component';
import { RevealDirective } from './reveal.directive';

/** Llamado a unirse que cierra la mayoría de las páginas. */
@Component({
  selector: 'app-join-cta',
  imports: [IconComponent, RouterLink, RevealDirective],
  template: `
    <section class="section join-cta">
      <div class="container join-cta-inner" reveal>
        <div>
          <p class="kicker"><span class="kicker-line" aria-hidden="true"></span>Sé parte de la familia</p>
          <h2>¿Quieres bailar <em>con nosotros?</em></h2>
          <p class="lead">Buscamos bailarines con ganas de aprender, compartir y llevar la tradición a cada avenida. No necesitas experiencia previa.</p>
        </div>
        <div class="actions">
          <a class="button button-primary" routerLink="/unete/">Quiero unirme <app-icon name="arrow-right" /></a>
          <a class="button button-wa" [href]="whatsapp" target="_blank" rel="noopener"><app-icon name="whatsapp" /> Pregúntanos</a>
        </div>
      </div>
    </section>
  `,
})
export class JoinCtaComponent {
  readonly whatsapp = whatsappLink('Hola, Mi Viejo. Quiero bailar con ustedes y tengo una consulta:');
}

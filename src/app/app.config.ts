import { ApplicationConfig, inject, provideAppInitializer } from '@angular/core';
import { UrlSerializer, provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { ContentService } from './core/content.service';
import { SeoService } from './core/seo.service';
import { SessionService } from './core/session.service';
import { TrailingSlashUrlSerializer } from './core/url-serializer';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' })),
    { provide: UrlSerializer, useClass: TrailingSlashUrlSerializer },
    // El contenido se carga una vez antes de mostrar la primera página.
    provideAppInitializer(async () => {
      const seo = inject(SeoService);
      const session = inject(SessionService);
      await inject(ContentService).load();
      seo.init();
      // La sesión se recupera en segundo plano: no retrasa la primera página.
      void session.restore();
    }),
  ],
};

import { ApplicationConfig, inject, provideAppInitializer } from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { ContentService } from './core/content.service';
import { SeoService } from './core/seo.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' })),
    // El contenido se carga una vez antes de mostrar la primera página.
    provideAppInitializer(async () => {
      const seo = inject(SeoService);
      await inject(ContentService).load();
      seo.init();
    }),
  ],
};

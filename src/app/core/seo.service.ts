import { DOCUMENT, Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { img } from './config';
import { ContentService } from './content.service';

const DEFAULT_DESCRIPTION = 'Caporales Mi Viejo: agrupación de folklore boliviano. Tradición que danza, pasión que nos une.';
const DEFAULT_IMAGE = '/og-default.jpg';

/** Actualiza descripción, Open Graph y URL canónica en cada navegación. */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly meta = inject(Meta);
  private readonly title = inject(Title);
  private readonly doc = inject(DOCUMENT);
  private readonly content = inject(ContentService);
  private readonly router = inject(Router);

  init(): void {
    const router = this.router;
    router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      let route = router.routerState.snapshot.root;
      while (route.firstChild) route = route.firstChild;
      this.apply(route);
    });
  }

  private apply(route: ActivatedRouteSnapshot): void {
    const id = route.paramMap.get('id');
    const path = route.routeConfig?.path ?? '';
    const detail = path.startsWith('eventos/') ? this.content.event(id) : path.startsWith('noticias/') ? this.content.news(id) : undefined;
    const description = detail ? ('summary' in detail ? detail.summary : detail.description) : ((route.data['description'] as string | undefined) ?? DEFAULT_DESCRIPTION);
    const origin = this.doc.location.origin;
    const image = origin + (detail?.image ? img(detail.image) : DEFAULT_IMAGE);
    const url = origin + this.doc.location.pathname;
    const title = this.title.getTitle();

    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ property: 'og:title', content: title });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:image', content: image });
    this.meta.updateTag({ property: 'og:url', content: url });
    this.meta.updateTag({ property: 'og:type', content: detail && 'summary' in detail ? 'article' : 'website' });
    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });

    let canonical = this.doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = this.doc.createElement('link');
      canonical.rel = 'canonical';
      this.doc.head.appendChild(canonical);
    }
    canonical.href = url;
  }
}

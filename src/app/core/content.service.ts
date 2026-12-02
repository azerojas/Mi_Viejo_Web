import { Injectable, computed, signal } from '@angular/core';
import { CONTENT_URL } from './config';
import { upcoming } from './dates';
import { EMPTY_CONTENT, EventItem, NewsItem, SiteContent } from './models';

/**
 * Fuente única del contenido del sitio. Se carga una sola vez al iniciar la aplicación
 * (ver `provideAppInitializer` en app.config.ts) desde `public/content/contenido.json`,
 * así el contenido se edita sin tocar código.
 */
@Injectable({ providedIn: 'root' })
export class ContentService {
  private readonly data = signal<SiteContent>(EMPTY_CONTENT);
  readonly error = signal(false);

  readonly content = this.data.asReadonly();
  readonly upcomingEvents = computed(() => upcoming(this.data().eventos));
  readonly newsByDate = computed(() => [...this.data().noticias].sort((a, b) => b.date.localeCompare(a.date)));

  async load(fetcher: typeof fetch = fetch): Promise<void> {
    try {
      const response = await fetcher(CONTENT_URL);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      this.data.set({ ...EMPTY_CONTENT, ...((await response.json()) as Partial<SiteContent>) });
    } catch (err) {
      console.error('No se pudo cargar el contenido del sitio', err);
      this.error.set(true);
    }
  }

  event(id: string | null | undefined): EventItem | undefined {
    return this.data().eventos.find((e) => e.id === id);
  }

  news(id: string | null | undefined): NewsItem | undefined {
    return this.data().noticias.find((n) => n.id === id);
  }
}

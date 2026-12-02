import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Meta, Title } from '@angular/platform-browser';
import { appConfig } from './app.config';
import { ContentService } from './core/content.service';
import { SeoService } from './core/seo.service';

describe('arranque de la aplicación', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true, status: 200,
      json: async () => ({ noticias: [{ id: 'n1', title: 'Noticia uno', summary: 'Resumen uno', date: '2026-11-01', image: 'a.jpg', body: '', category: 'X' }] }),
    } as Response);
  });
  afterEach(() => vi.restoreAllMocks());

  it('ejecuta los inicializadores sin errores de inyección y carga el contenido', async () => {
    TestBed.configureTestingModule({ providers: appConfig.providers });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(TestBed.inject(ContentService).content().noticias).toHaveLength(1);
  });

  it('SeoService actualiza la descripción según la ruta', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'noticias/:id', children: [], title: 'Detalle' }, { path: '**', children: [], data: { description: 'Genérica' } }])],
    });
    const content = TestBed.inject(ContentService);
    await content.load();
    TestBed.inject(SeoService).init();
    const router = TestBed.inject(Router);
    const meta = TestBed.inject(Meta);
    await router.navigateByUrl('/noticias/n1');
    expect(meta.getTag('name="description"')?.content).toBe('Resumen uno');
    expect(meta.getTag('property="og:type"')?.content).toBe('article');
    await router.navigateByUrl('/otra');
    expect(meta.getTag('name="description"')?.content).toBe('Genérica');
    expect(TestBed.inject(Title)).toBeTruthy();
  });
});

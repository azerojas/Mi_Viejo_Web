import { TestBed } from '@angular/core/testing';
import { ContentService } from './content.service';

const json = (body: unknown, ok = true) => (async () => ({ ok, status: ok ? 200 : 500, json: async () => body })) as unknown as typeof fetch;

describe('ContentService', () => {
  let service: ContentService;
  beforeEach(() => {
    service = TestBed.inject(ContentService);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('carga el contenido y completa las secciones que falten', async () => {
    await service.load(json({ filiales: ['La Paz'] }));
    expect(service.content().filiales).toEqual(['La Paz']);
    expect(service.content().noticias).toEqual([]);
    expect(service.error()).toBe(false);
  });

  it('ordena las noticias de la más nueva a la más antigua y busca por id', async () => {
    const n = (id: string, date: string) => ({ id, date, title: id, summary: '', image: '', body: '', category: '' });
    await service.load(json({ noticias: [n('vieja', '2026-01-01'), n('nueva', '2026-11-01')] }));
    expect(service.newsByDate().map((x) => x.id)).toEqual(['nueva', 'vieja']);
    expect(service.news('vieja')?.date).toBe('2026-01-01');
    expect(service.news('no-existe')).toBeUndefined();
  });

  it('no rompe la aplicación si el contenido no se puede cargar', async () => {
    await service.load(json({}, false));
    expect(service.error()).toBe(true);
    expect(service.content().eventos).toEqual([]);
  });
});

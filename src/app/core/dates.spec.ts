import { carnivalCountdown, carnivalSaturday, dateLabel, easter, eventDate, upcoming } from './dates';
import { EventItem } from './models';

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const ev = (id: string, date: string): EventItem => ({ id, title: id, date, place: '', image: '', description: '' });

describe('easter', () => {
  it('calcula el Domingo de Pascua de años conocidos', () => {
    expect(ymd(easter(2024))).toBe('2024-03-31');
    expect(ymd(easter(2025))).toBe('2025-04-20');
    expect(ymd(easter(2026))).toBe('2026-04-05');
    expect(ymd(easter(2027))).toBe('2027-03-28');
  });
});

describe('carnivalSaturday', () => {
  it('es el sábado 50 días antes de Pascua', () => {
    expect(ymd(carnivalSaturday(2026))).toBe('2026-02-14');
    expect(ymd(carnivalSaturday(2027))).toBe('2027-02-06');
    expect(carnivalSaturday(2027).getDay()).toBe(6);
  });
});

describe('carnivalCountdown', () => {
  it('apunta al carnaval del año siguiente cuando el de este año ya pasó', () => {
    const c = carnivalCountdown(new Date(2026, 11, 2, 12, 0, 0));
    expect(c.year).toBe(2027);
    expect(c.values).toHaveLength(4);
    expect(c.progress).toBeGreaterThan(0);
    expect(c.progress).toBeLessThan(100);
  });

  it('cuenta exactamente un día cuando falta un día', () => {
    const target = carnivalSaturday(2027);
    const dayBefore = new Date(target.getTime() - 86_400_000);
    expect(carnivalCountdown(dayBefore).values).toEqual(['01', '00', '00', '00']);
  });
});

describe('fechas de eventos', () => {
  it('marca como por confirmar los eventos sin fecha', () => {
    expect(eventDate(ev('a', ''))).toMatchObject({ confirmed: false, label: 'Fecha por confirmar' });
    expect(dateLabel('')).toBe('Fecha por confirmar');
  });

  it('separa día y mes de una fecha confirmada', () => {
    const d = eventDate(ev('a', '2027-02-06'));
    expect(d.confirmed).toBe(true);
    expect(d.day).toBe('06');
    expect(d.month.toLowerCase()).toContain('feb');
  });

  it('filtra eventos pasados y ordena del más próximo al más lejano, con los sin fecha al final', () => {
    const today = new Date(2026, 11, 2);
    const list = upcoming([ev('sin-fecha', ''), ev('pasado', '2026-01-01'), ev('lejano', '2027-06-01'), ev('hoy', '2026-12-02'), ev('pronto', '2027-02-06')], today);
    expect(list.map((e) => e.id)).toEqual(['hoy', 'pronto', 'lejano', 'sin-fecha']);
  });
});

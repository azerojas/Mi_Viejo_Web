import { EventItem } from './models';

const LOCALE = 'es-BO';
const noon = (date: string) => new Date(`${date}T12:00:00`);

export const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** "20 de noviembre de 2026" o "Fecha por confirmar". */
export function dateLabel(date: string): string {
  return date ? new Intl.DateTimeFormat(LOCALE, { dateStyle: 'long' }).format(noon(date)) : 'Fecha por confirmar';
}

/** "20 nov". */
export function shortDate(date: string): string {
  return new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' }).format(noon(date)).replace('.', '');
}

export interface EventDate { day: string; month: string; weekday: string; label: string; confirmed: boolean }

/** Partes de la fecha de un evento, listas para tarjetas y entradas. */
export function eventDate(event: Pick<EventItem, 'date'>): EventDate {
  if (!event.date) return { day: '', month: '', weekday: '', label: dateLabel(''), confirmed: false };
  const d = noon(event.date);
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALE, o).format(d).replace('.', '');
  return { day: String(d.getDate()).padStart(2, '0'), month: fmt({ month: 'short' }), weekday: fmt({ weekday: 'long' }), label: dateLabel(event.date), confirmed: true };
}

/** Eventos sin fecha o con fecha de hoy en adelante, del más próximo al más lejano (los sin fecha al final). */
export function upcoming(events: EventItem[], today = new Date()): EventItem[] {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return events
    .filter((e) => !e.date || new Date(`${e.date}T00:00:00`) >= start)
    .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
}

/** Domingo de Pascua (algoritmo gregoriano anónimo). */
export function easter(year: number): Date {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

/** Sábado de la Entrada del Carnaval de Oruro: 50 días antes del Domingo de Pascua. */
export function carnivalSaturday(year: number): Date {
  const date = easter(year);
  date.setDate(date.getDate() - 50);
  return date;
}

export interface Countdown { values: string[]; progress: number; label: string; year: number }

/** Cuenta regresiva hasta el próximo Carnaval de Oruro y avance desde el anterior. */
export function carnivalCountdown(now = new Date()): Countdown {
  let target = carnivalSaturday(now.getFullYear());
  if (target <= now) target = carnivalSaturday(now.getFullYear() + 1);
  const previous = carnivalSaturday(target.getFullYear() - 1);
  let s = Math.floor((target.getTime() - now.getTime()) / 1000);
  const days = Math.floor(s / 86400); s %= 86400;
  const hours = Math.floor(s / 3600); s %= 3600;
  const progress = Math.min(99, Math.floor(((now.getTime() - previous.getTime()) / (target.getTime() - previous.getTime())) * 100));
  const label = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }).format(target);
  return {
    values: [days, hours, Math.floor(s / 60), s % 60].map((v) => String(v).padStart(2, '0')),
    progress,
    label: capitalize(label),
    year: target.getFullYear(),
  };
}

import { NewsItem } from './models';

/** Minutos de lectura estimados (200 palabras por minuto, mínimo 1). */
export function readingTime(news: Pick<NewsItem, 'summary' | 'body'>): number {
  const words = `${news.summary} ${news.body}`.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/** Separa el cuerpo de una noticia en párrafos (separados por una línea en blanco). */
export function paragraphs(body: string): string[] {
  return body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}

/** Posición circular de `i` respecto a `active` en una lista de `n` elementos, en el rango (-n/2, n/2]. */
export function circularOffset(i: number, active: number, n: number): number {
  let o = (((i - active) % n) + n) % n;
  if (o > n / 2) o -= n;
  return o;
}

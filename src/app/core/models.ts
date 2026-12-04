/** Modelos del contenido del sitio (ver `public/content/contenido.json`). */

/**
 * `image` es opcional en todo el contenido: sin foto, cada componente muestra su versión tipográfica.
 * Usa solo fotos propias de la agrupación.
 */

/** `date` en formato AAAA-MM-DD (vacío = por confirmar). `time` opcional, p. ej. '09:00'. */
/** `address`: dirección exacta para el mapa (si falta, se busca por `place`). */
/** `price`: costo de la inscripción en unidades (30 = 30,00) y `currency` su moneda ('BOB' o 'USD'; si falta, 'BOB'). Sin `price`, es gratuita. */
export interface EventItem { id: string; title: string; date: string; place: string; description: string; image?: string; category?: string; time?: string; address?: string; price?: number; currency?: 'BOB' | 'USD' }

/** `body` admite varios párrafos separados por una línea en blanco. */
export interface NewsItem { id: string; title: string; summary: string; date: string; body: string; category: string; image?: string; caption?: string }

export interface HistoryItem { year: string; title: string; text: string; image?: string }
export interface Photo { src: string; alt: string }
export interface Video { id: string; title: string; kicker: string }
export interface Metric { value: number; suffix: string; label: string }
export interface Guide { name: string; role: string; years: string; description: string; group: string; image?: string }
export interface Rank { name: string; label: string; description: string; image?: string }
export interface Garment { name: string; description: string; image?: string }

export interface SiteContent {
  cifras: Metric[];
  eventos: EventItem[];
  noticias: NewsItem[];
  historia: HistoryItem[];
  galeria: Photo[];
  videos: Video[];
  filiales: string[];
  guias: Guide[];
  filas: Rank[];
  indumentaria: Garment[];
}

export const EMPTY_CONTENT: SiteContent = {
  cifras: [], eventos: [], noticias: [], historia: [], galeria: [], videos: [], filiales: [], guias: [], filas: [], indumentaria: [],
};

/** Modelos del contenido del sitio (ver `public/content/contenido.json`). */

/** `date` en formato AAAA-MM-DD (vacío = por confirmar). `time` opcional, p. ej. '09:00'. */
export interface EventItem { id: string; title: string; date: string; place: string; image: string; description: string; category?: string; time?: string }

/** `body` admite varios párrafos separados por una línea en blanco. */
export interface NewsItem { id: string; title: string; summary: string; date: string; image: string; body: string; category: string; caption?: string }

export interface HistoryItem { year: string; title: string; text: string; image: string }
export interface Photo { src: string; alt: string }
export interface Video { id: string; title: string; kicker: string }
export interface Metric { value: number; suffix: string; label: string }
export interface Guide { name: string; role: string; years: string; description: string; group: string; image: string; silhouette: string }
export interface Rank { name: string; label: string; description: string; image: string }
/** `rank` debe coincidir con el `name` de una fila. */
export interface RowDancer { src: string; rank: string }
export interface Garment { name: string; description: string; image: string }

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
  siluetasFilas: RowDancer[];
  indumentaria: Garment[];
}

export const EMPTY_CONTENT: SiteContent = {
  cifras: [], eventos: [], noticias: [], historia: [], galeria: [], videos: [], filiales: [], guias: [], filas: [], siluetasFilas: [], indumentaria: [],
};

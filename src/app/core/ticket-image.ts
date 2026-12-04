import { eventDate } from './dates';
import { qrMatrix } from './qr';
import { EventSummary } from './session.service';

/** Lo que se imprime en la imagen: sirve para una entrada comprada o para una inscripción. */
export interface TicketArt {
  /** Contenido del QR. */
  code: string;
  /** Cinta de arriba, p. ej. «Entrada · General» o «Inscripción». */
  tag: string;
  /** Línea bajo el QR, p. ej. «Entrada 1 de 2 · Compra MV-…» o el nombre de quien se inscribió. */
  line: string;
  event: Pick<EventSummary, 'slug' | 'title' | 'date' | 'time' | 'place'>;
  /** Parte final del nombre del archivo (compra y número, o «inscripcion»). */
  ref: string;
}

/** Imagen de una entrada comprada. */
export function ticketArt(t: { code: string; type: string; orderCode: string; event: TicketArt['event'] }, index?: number, total?: number): TicketArt {
  const nth = index && total ? `Entrada ${index} de ${total} · ` : '';
  return { code: t.code, tag: `Entrada · ${t.type}`, line: `${nth}Compra ${t.orderCode}`, event: t.event, ref: `${t.orderCode}${index ? `-${index}` : ''}` };
}

/** Imagen de una inscripción (a nombre de quien se inscribió). */
export function enrollmentArt(e: { code: string; event: TicketArt['event'] }, holder: string): TicketArt {
  return { code: e.code, tag: 'Inscripción', line: holder, event: e.event, ref: 'inscripcion' };
}

const W = 1080;
const H = 1920;
const INK = '#0b0806';
const BRAND = '#d97943';
const BRAND_LIGHT = '#f0a878';
const SOFT = '#ffffffb3';
const HEADING = '"Oswald Variable", Oswald, Impact, sans-serif';
const SERIF = '"Cormorant Garamond Variable", "Cormorant Garamond", Georgia, serif';
const SANS = '"Montserrat Variable", Montserrat, system-ui, sans-serif';

/** Bordes de la entrada y altura de la perforación. */
const X0 = 64, X1 = W - 64, Y0 = 72, Y1 = H - 72, CUT = 1060, R = 44;

let logo: Promise<HTMLImageElement | null> | undefined;
const loadLogo = () =>
  (logo ??= new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = '/assets/images/logo-transparent.png';
  }));

/** Las fuentes del sitio deben estar cargadas antes de dibujar (si no, el lienzo usa las del sistema). */
const loadFonts = () =>
  Promise.all([`700 96px ${HEADING}`, `italic 500 48px ${SERIF}`, `600 30px ${SANS}`, `800 26px ${SANS}`].map((f) => document.fonts.load(f).catch(() => []))).then(() => undefined);

function spacing(ctx: CanvasRenderingContext2D, px: number): void {
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${px}px`;
}

/** Corta un texto en líneas que caben en `max`; la última se acorta con «…» si sobra texto. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, lines: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= max || !line) line = next;
    else {
      out.push(line);
      line = word;
    }
  }
  if (line) out.push(line);
  if (out.length <= lines) return out;
  const kept = out.slice(0, lines);
  let last = kept[lines - 1];
  while (last && ctx.measureText(`${last}…`).width > max) last = last.slice(0, -1);
  kept[lines - 1] = `${last.trimEnd()}…`;
  return kept;
}

/** Silueta de la entrada: rectángulo redondeado con dos muescas a la altura de la perforación. */
function outline(ctx: CanvasRenderingContext2D): void {
  const n = 34;
  ctx.beginPath();
  ctx.moveTo(X0 + R, Y0);
  ctx.arcTo(X1, Y0, X1, Y0 + R, R);
  ctx.lineTo(X1, CUT - n);
  ctx.arc(X1, CUT, n, -Math.PI / 2, Math.PI / 2, true);
  ctx.arcTo(X1, Y1, X1 - R, Y1, R);
  ctx.arcTo(X0, Y1, X0, Y1 - R, R);
  ctx.lineTo(X0, CUT + n);
  ctx.arc(X0, CUT, n, Math.PI / 2, -Math.PI / 2, true);
  ctx.arcTo(X0, Y0, X0 + R, Y0, R);
  ctx.closePath();
}

/** Dibuja la entrada (1080 × 1920, formato de pantalla de celular) y la devuelve como PNG. */
export async function ticketImage(t: TicketArt): Promise<Blob> {
  const [qr, mark] = await Promise.all([qrMatrix(t.code), loadLogo(), loadFonts()]);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  const cx = W / 2;

  // Fondo: tinta con un resplandor de bronce arriba.
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(cx, 0, 0, cx, 0, 1100);
  glow.addColorStop(0, '#d9794359');
  glow.addColorStop(1, '#d9794300');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Cuerpo de la entrada.
  outline(ctx);
  const body = ctx.createLinearGradient(0, Y0, 0, Y1);
  body.addColorStop(0, '#2e1e15');
  body.addColorStop(0.55, '#1b130e');
  body.addColorStop(1, '#130e0a');
  ctx.fillStyle = body;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#d979438c';
  ctx.stroke();

  // Perforación.
  ctx.save();
  ctx.setLineDash([16, 14]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff40';
  ctx.beginPath();
  ctx.moveTo(X0 + 56, CUT);
  ctx.lineTo(X1 - 56, CUT);
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // La parte de arriba se centra en su espacio: títulos cortos o largos quedan equilibrados.
  ctx.font = `700 104px ${HEADING}`;
  const title = wrap(ctx, t.event.title.toUpperCase(), X1 - X0 - 140, 3);
  ctx.font = `600 32px ${SANS}`;
  const place = wrap(ctx, t.event.place, X1 - X0 - 160, 2);
  const height = 504 + title.length * 116 + 82 + (place.length - 1) * 44;
  const L = Y0 + Math.max(40, (CUT - Y0 - height) / 2);

  // Marca.
  if (mark) ctx.drawImage(mark, cx - 105, L, 210, 210);
  ctx.fillStyle = BRAND;
  ctx.font = `800 26px ${SANS}`;
  spacing(ctx, 9);
  ctx.fillText('CAPORALES MI VIEJO', cx + 4.5, L + 264);
  spacing(ctx, 0);

  // Tipo de entrada, en una cinta.
  ctx.font = `800 28px ${SANS}`;
  spacing(ctx, 6);
  const tag = t.tag.toUpperCase();
  const tw = Math.min(ctx.measureText(tag).width + 72, X1 - X0 - 120);
  ctx.fillStyle = BRAND;
  ctx.beginPath();
  ctx.roundRect(cx - tw / 2, L + 306, tw, 62, 31);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.fillText(tag, cx + 3, L + 348, tw - 48);
  spacing(ctx, 0);

  // Nombre del evento.
  ctx.fillStyle = '#fff';
  ctx.font = `700 104px ${HEADING}`;
  const lh = 116; // aire para las tildes de las mayúsculas (Ñ, Á…)
  let y = L + 504;
  for (const line of title) {
    ctx.fillText(line, cx, y);
    y += lh;
  }

  // Fecha, hora y lugar.
  const d = eventDate({ date: t.event.date ?? '' });
  ctx.fillStyle = BRAND_LIGHT;
  ctx.font = `italic 500 52px ${SERIF}`;
  const when = d.confirmed ? `${d.weekday} ${d.label}` : d.label;
  ctx.fillText(t.event.time ? `${when} · ${t.event.time}` : when, cx, y + 6, X1 - X0 - 120);
  ctx.fillStyle = SOFT;
  ctx.font = `600 32px ${SANS}`;
  y += 70;
  for (const line of place) {
    ctx.fillText(line, cx, y);
    y += 44;
  }

  // QR sobre una tarjeta blanca.
  const box = 520, bx = cx - box / 2, by = CUT + 64;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.roundRect(bx, by, box, box, 36);
  ctx.fill();
  const quiet = 34;
  const cell = Math.floor((box - quiet * 2) / qr.count);
  const ox = bx + (box - cell * qr.count) / 2, oy = by + (box - cell * qr.count) / 2;
  ctx.fillStyle = '#120d0a';
  for (let r = 0; r < qr.count; r++) for (let c = 0; c < qr.count; c++) if (qr.dark(r, c)) ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);

  // Datos de la compra.
  y = by + box + 74;
  ctx.fillStyle = '#fff';
  ctx.font = `700 40px ${HEADING}`;
  spacing(ctx, 2);
  ctx.fillText(t.line.toUpperCase(), cx + 1, y, X1 - X0 - 120);
  spacing(ctx, 0);
  ctx.fillStyle = SOFT;
  ctx.font = `600 28px ${SANS}`;
  ctx.fillText('Muestra este QR al ingresar · Vale una sola vez', cx, y + 52, X1 - X0 - 120);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'));
}

/** Nombre del archivo: evento y compra, sin caracteres raros. */
export function ticketFileName(t: TicketArt): string {
  const slug = t.event.slug.replace(/[^a-z0-9-]+/gi, '-').slice(0, 40);
  return `entrada-${slug}-${t.ref.replace(/[^a-z0-9-]+/gi, '-')}.png`;
}

/** Genera la imagen y la guarda en el dispositivo (descarga del navegador). */
export async function saveTicketImage(t: TicketArt): Promise<void> {
  const url = URL.createObjectURL(await ticketImage(t));
  const a = document.createElement('a');
  a.href = url;
  a.download = ticketFileName(t);
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Guarda varias entradas, una imagen por cada una (con una pausa breve para que el navegador acepte todas). */
export async function saveTicketImages(list: TicketArt[]): Promise<void> {
  for (const [i, t] of list.entries()) {
    if (i) await new Promise((r) => setTimeout(r, 400));
    await saveTicketImage(t);
  }
}

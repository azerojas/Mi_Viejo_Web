import { z } from 'zod';

/** Imagen: nombre de archivo de /assets/images o URL https (nunca javascript:, data: ni http plano). */
export const imageRef = z
  .string()
  .trim()
  .max(300)
  .refine((v) => /^[\w.-]+\.(jpe?g|png|webp|avif)$/i.test(v) || /^https:\/\/[^\s"'<>]+$/i.test(v), 'Imagen inválida: usa un nombre de archivo o una URL https.');

/** Fecha de hoy en Bolivia (los eventos «próximos» se cuentan con la hora local de la agrupación). */
export const todayInBolivia = (): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz' }).format(new Date());

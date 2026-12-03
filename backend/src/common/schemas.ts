import { z } from 'zod';

/** Texto de una línea: recorta espacios y quita caracteres de control. */
export const line = (min: number, max: number) =>
  z.string().transform((s) => s.replace(/[\u0000-\u001f\u007f]/g, '').trim()).pipe(z.string().min(min).max(max));
/** Texto largo: conserva saltos de línea, quita el resto de caracteres de control. */
export const text = (max: number) =>
  z.string().transform((s) => s.replace(/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f]/g, '').trim()).pipe(z.string().max(max));
export const email = z.string().trim().toLowerCase().pipe(z.email('Correo inválido.').max(254));
/** Contraseña: largo antes que reglas de composición (NIST 800-63B). Tope para evitar abuso del hash. */
export const password = z.string().min(10, 'Usa al menos 10 caracteres.').max(128);
export const uuid = z.uuid();
export const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Solo minúsculas, números y guiones.').max(80);
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato AAAA-MM-DD.');
export const page = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type Page = z.infer<typeof page>;
export const paged = <T>(items: T[], total: number, p: Page) => ({ items, total, page: p.page, limit: p.limit, pages: Math.ceil(total / p.limit) });

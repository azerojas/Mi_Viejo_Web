import { z } from 'zod';
import { email, line, page, text } from '../../common/schemas';

/** Mismos nombres de campo que el formulario del sitio (src/app/pages/formulario.ts). */
export const JoinRequestDto = z.object({
  name: line(3, 80),
  email,
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, 'Teléfono inválido.'),
  filial: line(2, 60),
  experiencia: z.enum(['Ninguna', 'Menos de un año', 'Un año o más']),
  fila: line(2, 40).optional(),
  message: text(1500).optional(),
  consentimiento: z.union([z.literal(true), z.literal('on'), z.literal('true')], { error: 'Necesitamos tu autorización para responderte.' }),
  /** Campo trampa: invisible para personas; si llega con texto, es un bot. */
  website: z.string().max(200).optional(),
});
export type JoinRequestDto = z.infer<typeof JoinRequestDto>;

export const JoinQuery = page.extend({ status: z.enum(['pending', 'approved', 'rejected']).default('pending') });
export type JoinQuery = z.infer<typeof JoinQuery>;
export const ApproveDto = z.object({ role: z.enum(['member', 'guide']).default('member') }).default({ role: 'member' });

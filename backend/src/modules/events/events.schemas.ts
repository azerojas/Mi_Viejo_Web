import { z } from 'zod';
import { isoDate, line, page, slug, text } from '../../common/schemas';
import { imageRef } from '../../common/media';
import { CURRENCIES } from '../../common/money';

const fields = {
  slug,
  title: line(2, 120),
  description: text(4000).pipe(z.string().min(1)),
  date: isoDate.nullable().optional(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Formato HH:MM.').nullable().optional(),
  place: line(2, 160),
  address: line(2, 200).nullable().optional(),
  category: line(2, 60).nullable().optional(),
  image: imageRef.nullable().optional(),
  capacity: z.number().int().min(1).max(100_000).nullable().optional(),
  enrollmentOpen: z.boolean().optional(),
  /** Costo de la inscripción en centavos (3000 = 30,00); null = gratuita. */
  feeCents: z.number().int().min(1).max(100_000_000).nullable().optional(),
  currency: z.enum(CURRENCIES).optional(),
  published: z.boolean().optional(),
};

export const CreateEventDto = z.strictObject(fields);
export const UpdateEventDto = z.strictObject(fields).partial().refine((v) => Object.keys(v).length > 0, 'Envía al menos un campo.');
export const EventQuery = page.extend({ scope: z.enum(['upcoming', 'all']).default('upcoming') });
export const SimulatedOutcome = z.strictObject({ outcome: z.enum(['approved', 'rejected']) });
export type SimulatedOutcome = z.infer<typeof SimulatedOutcome>;
export type CreateEventDto = z.infer<typeof CreateEventDto>;
export type UpdateEventDto = z.infer<typeof UpdateEventDto>;
export type EventQuery = z.infer<typeof EventQuery>;

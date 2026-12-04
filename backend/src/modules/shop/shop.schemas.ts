import { z } from 'zod';
import { slug, uuid } from '../../common/schemas';

export const CreateOrderDto = z.strictObject({
  event: slug,
  items: z
    .array(z.strictObject({ ticketTypeId: uuid, quantity: z.number().int().min(1).max(20) }))
    .min(1, 'Elige al menos una entrada.')
    .max(10)
    .refine((items) => new Set(items.map((i) => i.ticketTypeId)).size === items.length, 'Cada tipo de entrada va una sola vez.'),
});
export type CreateOrderDto = z.infer<typeof CreateOrderDto>;

/** Clave de idempotencia (cabecera `Idempotency-Key`): la genera el cliente por cada intento de compra. */
export const IdempotencyKey = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, 'Idempotency-Key inválida.').optional();

export const SimulatedConfirmDto = z.strictObject({ orderId: uuid, outcome: z.enum(['approved', 'rejected']) });
export type SimulatedConfirmDto = z.infer<typeof SimulatedConfirmDto>;

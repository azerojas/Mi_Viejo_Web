import { z } from 'zod';
import { line, uuid } from '../../common/schemas';
import { DELIVERY_CITIES } from './store.constants';

const phone = line(6, 30).pipe(z.string().regex(/^\+?[0-9 ()-]+$/, 'Celular inválido.'));

/**
 * Pedido de la tienda. El cliente manda solo variantes y cantidades: precios y costo de envío los pone el servidor.
 * Con envío se exigen ciudad (de la lista) y dirección; con recojo no se guardan.
 */
export const CreateStoreOrderDto = z
  .strictObject({
    items: z
      .array(z.strictObject({ variantId: uuid, quantity: z.number().int().min(1).max(10) }))
      .min(1, 'Tu bolsa está vacía.')
      .max(20)
      .refine((items) => new Set(items.map((i) => i.variantId)).size === items.length, 'Cada producto va una sola vez.'),
    fulfillment: z.enum(['pickup', 'delivery']),
    recipient: line(3, 120),
    phone,
    city: z.enum(DELIVERY_CITIES.map((c) => c.name) as [string, ...string[]]).optional(),
    address: line(5, 200).optional(),
    reference: line(0, 200).optional(),
  })
  .superRefine((dto, ctx) => {
    if (dto.fulfillment !== 'delivery') return;
    if (!dto.city) ctx.addIssue({ code: 'custom', path: ['city'], message: 'Elige la ciudad de envío.' });
    if (!dto.address) ctx.addIssue({ code: 'custom', path: ['address'], message: 'Escribe la dirección de envío.' });
  });
export type CreateStoreOrderDto = z.infer<typeof CreateStoreOrderDto>;

export const StoreSimulatedConfirmDto = z.strictObject({ orderId: uuid, outcome: z.enum(['approved', 'rejected']) });

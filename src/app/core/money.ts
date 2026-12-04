import { EventItem } from './models';

/** Monedas con las que se cobra (las mismas que acepta la API). */
export type Currency = 'BOB' | 'USD';
const SYMBOL: Record<string, string> = { BOB: 'Bs', USD: 'US$' };

/** Monto en centavos con su moneda: «Bs 30,00», «US$ 15,00». */
export const money = (cents: number, currency: string = 'BOB'): string =>
  `${SYMBOL[currency] ?? currency} ${(cents / 100).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Costo de la inscripción de un evento («Bs 30,00»), o '' si es gratuita. */
export const feeLabel = (e: Pick<EventItem, 'price' | 'currency'> | undefined): string => (e?.price ? money(Math.round(e.price * 100), e.currency) : '');

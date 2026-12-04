/** Monedas en las que se puede cobrar (código ISO 4217). Para sumar otra, agrégala aquí y en la restricción de la BD. */
export const CURRENCIES = ['BOB', 'USD'] as const;
export type Currency = (typeof CURRENCIES)[number];

const SYMBOL: Record<string, string> = { BOB: 'Bs', USD: 'US$' };

/** Monto en centavos con su moneda: «Bs 30.00», «US$ 15.00». */
export const formatMoney = (cents: number, currency = 'BOB') => `${SYMBOL[currency] ?? currency} ${(cents / 100).toFixed(2)}`;

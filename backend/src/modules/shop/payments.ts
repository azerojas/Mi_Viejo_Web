import { randomBytes } from 'node:crypto';

/** Lo que el cliente debe hacer para pagar: pantalla de prueba, ir a la pasarela o mostrar un QR. */
export type PaymentAction = { type: 'simulated' } | { type: 'redirect'; url: string } | { type: 'qr'; image: string; expiresAt: string };

export interface PaymentRequest { orderId: string; code: string; amountCents: number; currency: string; description: string }

/**
 * Puerto de pagos (patrón puerto/adaptador). La tienda solo conoce esta interfaz: conectar un proveedor real
 * (QR interoperable de un banco, Libélula…) es escribir otro adaptador y su webhook, sin tocar órdenes ni entradas.
 * El proveedor real debe confirmar con una notificación firmada que se verifica en el servidor, nunca con datos del navegador.
 */
export interface PaymentProvider {
  readonly name: string;
  start(req: PaymentRequest): Promise<{ ref: string; action: PaymentAction }>;
}

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

/** Pago de prueba: no cobra. La pantalla de prueba del sitio decide si se aprueba o se rechaza. */
export class SimulatedPaymentProvider implements PaymentProvider {
  readonly name = 'simulated';

  async start(): Promise<{ ref: string; action: PaymentAction }> {
    return { ref: `sim_${randomBytes(12).toString('hex')}`, action: { type: 'simulated' } };
  }
}

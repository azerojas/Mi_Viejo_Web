import { Injectable, computed, signal } from '@angular/core';

/** Una línea de la bolsa. Guarda lo necesario para mostrarla sin pedir nada al servidor; el precio real lo pone el servidor al pedir. */
export interface BagLine { variantId: string; slug: string; name: string; size: string; color: string; priceCents: number; quantity: number }

const KEY = 'mv:bag';
/** Unidades como máximo por producto en un pedido (igual que el servidor). */
export const MAX_PER_LINE = 10;

/**
 * Bolsa de compras de la tienda. Vive en el navegador (localStorage) y sobrevive a ingresar o crear la cuenta.
 * Solo guarda productos y cantidades: nada personal.
 */
@Injectable({ providedIn: 'root' })
export class BagService {
  readonly lines = signal<BagLine[]>(this.read());
  readonly count = computed(() => this.lines().reduce((n, l) => n + l.quantity, 0));
  readonly subtotal = computed(() => this.lines().reduce((sum, l) => sum + l.priceCents * l.quantity, 0));

  constructor() {
    // Otra pestaña cambió la bolsa: se refleja aquí.
    if (typeof window !== 'undefined') window.addEventListener('storage', (e) => e.key === KEY && this.lines.set(this.read()));
  }

  /** Suma unidades a la línea (o la crea). Devuelve cuántas quedaron en la bolsa. */
  add(line: Omit<BagLine, 'quantity'>, quantity: number, max: number): number {
    const limit = Math.min(MAX_PER_LINE, max);
    let result = 0;
    this.save((list) => {
      const current = list.find((l) => l.variantId === line.variantId);
      result = Math.min(limit, (current?.quantity ?? 0) + quantity);
      return current ? list.map((l) => (l === current ? { ...l, ...line, quantity: result } : l)) : [...list, { ...line, quantity: result }];
    });
    return result;
  }

  setQuantity(variantId: string, quantity: number): void {
    this.save((list) => (quantity <= 0 ? list.filter((l) => l.variantId !== variantId) : list.map((l) => (l.variantId === variantId ? { ...l, quantity: Math.min(MAX_PER_LINE, quantity) } : l))));
  }

  remove(variantId: string): void {
    this.save((list) => list.filter((l) => l.variantId !== variantId));
  }

  clear(): void {
    this.save(() => []);
  }

  private save(change: (list: BagLine[]) => BagLine[]): void {
    const next = change(this.lines());
    this.lines.set(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* navegador sin almacenamiento: la bolsa dura lo que la pestaña */
    }
  }

  private read(): BagLine[] {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
      if (!Array.isArray(raw)) return [];
      return raw.filter(
        (l): l is BagLine =>
          !!l && typeof l.variantId === 'string' && typeof l.slug === 'string' && typeof l.name === 'string' && typeof l.size === 'string' &&
          typeof l.color === 'string' && Number.isInteger(l.priceCents) && Number.isInteger(l.quantity) && l.quantity > 0 && l.quantity <= MAX_PER_LINE,
      );
    } catch {
      return [];
    }
  }
}

/** «Negro · M» (sin las partes vacías). */
export const variantLabel = (v: { size: string; color: string }) => [v.color, v.size].filter(Boolean).join(' · ');

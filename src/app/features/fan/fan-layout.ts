/** FanLayout: cálculo puro de posiciones, sin depender del DOM (se prueba en fan-layout.spec.ts). */

export type FanVariant = 'compact' | 'wide';
export type FanSlot = { x: number; y: number; rotate: number; scale: number; z: number };

/** FanLayout: calcula posición, ángulo, escala y superposición de cada figura según su cantidad y el ancho disponible. */
export function fanLayout(count: number, width: number, variant: FanVariant): FanSlot[] {
  const center = (count - 1) / 2;
  const compact = variant === 'compact';
  const spread = compact ? Math.min(width * 0.24, 200) : Math.min(width / Math.max(count - 0.4, 1), 150);
  return Array.from({ length: count }, (_, i) => {
    const d = i - center;
    const a = Math.abs(d);
    if (compact) {
      return { x: d * spread, y: a * a * 10, rotate: d * 9, scale: a < 0.5 ? 1 : 1 - a * 0.12, z: 100 - Math.round(a * 10) };
    }
    const depth = i % 2 === 0 ? 1 : 0.86;
    return { x: d * spread, y: (i % 2 === 0 ? 0 : -14) + a * a * 3, rotate: d * 3.2, scale: depth * (1 - a * 0.025), z: (i % 2 === 0 ? 60 : 40) - Math.round(a) };
  });
}

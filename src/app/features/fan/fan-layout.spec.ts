import { fanLayout } from './fan-layout';

describe('fanLayout', () => {
  it('devuelve una posición por figura', () => {
    expect(fanLayout(5, 1000, 'compact')).toHaveLength(5);
    expect(fanLayout(0, 1000, 'wide')).toEqual([]);
  });

  it('es simétrico: la figura central no rota y queda delante', () => {
    const slots = fanLayout(5, 1000, 'compact');
    const center = slots[2]!;
    expect(center.x).toBe(0);
    expect(center.rotate).toBe(0);
    expect(center.scale).toBe(1);
    expect(Math.max(...slots.map((s) => s.z))).toBe(center.z);
    expect(slots[0]!.x).toBe(-slots[4]!.x);
    expect(slots[0]!.rotate).toBe(-slots[4]!.rotate);
  });

  it('se adapta al ancho disponible', () => {
    const narrow = fanLayout(3, 300, 'compact');
    const wide = fanLayout(3, 1200, 'compact');
    expect(Math.abs(narrow[0]!.x)).toBeLessThan(Math.abs(wide[0]!.x));
  });
});

/** Minutos que un pedido sin pagar retiene el stock. */
export const STORE_HOLD_MINUTES = 15;

/**
 * Ciudades con envío y su costo. DATOS FICTICIOS: reemplázalos por las tarifas reales del courier antes de publicar.
 */
export const DELIVERY_CITIES = [
  { name: 'Cochabamba', cents: 1_500, days: '1 a 2 días hábiles' },
  { name: 'La Paz', cents: 3_500, days: '2 a 4 días hábiles' },
  { name: 'El Alto', cents: 3_500, days: '2 a 4 días hábiles' },
  { name: 'Santa Cruz', cents: 3_500, days: '2 a 4 días hábiles' },
  { name: 'Oruro', cents: 3_000, days: '2 a 3 días hábiles' },
  { name: 'Sucre', cents: 3_500, days: '2 a 4 días hábiles' },
  { name: 'Potosí', cents: 4_000, days: '3 a 5 días hábiles' },
  { name: 'Tarija', cents: 4_000, days: '3 a 5 días hábiles' },
  { name: 'Trinidad', cents: 4_500, days: '3 a 6 días hábiles' },
  { name: 'Cobija', cents: 5_000, days: '4 a 7 días hábiles' },
] as const;

/** Punto de recojo. DATO FICTICIO: reemplázalo por el lugar y horario reales. */
export const PICKUP = {
  place: 'Punto de recojo Mi Viejo · Cochabamba',
  hours: 'Te avisamos por correo cuando tu pedido esté listo para recoger.',
};

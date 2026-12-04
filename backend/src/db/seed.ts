import argon2 from 'argon2';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { createPool } from './database';
import { eq } from 'drizzle-orm';
import { events, news, products, productVariants, ticketTypes, users } from './schema';

type AnyDb = PgDatabase<PgQueryResultHKT, Record<string, never>> | PgDatabase<PgQueryResultHKT, Record<string, unknown>>;
type Content = {
  eventos: { id: string; title: string; date: string; place: string; description: string; image?: string; category?: string; time?: string; address?: string; price?: number; currency?: 'BOB' | 'USD' }[];
  noticias: { id: string; title: string; summary: string; date: string; body: string; category: string; image?: string; caption?: string }[];
};

/** Eventos y noticias desde el contenido del sitio. Idempotente: no duplica lo que ya existe. */
export async function seedContent(db: AnyDb): Promise<{ events: number; news: number }> {
  const content = JSON.parse(readFileSync(resolve(__dirname, '../../../public/content/contenido.json'), 'utf8')) as Content;
  for (const e of content.eventos) {
    await db.insert(events).values({ slug: e.id, title: e.title, description: e.description, date: e.date || null, time: e.time || null, place: e.place, address: e.address || null, category: e.category || null, image: e.image || null, feeCents: e.price ? Math.round(e.price * 100) : null, currency: e.currency ?? 'BOB' }).onConflictDoNothing();
  }
  for (const n of content.noticias) {
    await db.insert(news).values({ slug: n.id, title: n.title, summary: n.summary, body: n.body, category: n.category, image: n.image || null, caption: n.caption || null, publishedAt: new Date(`${n.date}T12:00:00-04:00`) }).onConflictDoNothing();
  }
  return { events: content.eventos.length, news: content.noticias.length };
}

/**
 * Tipos de entrada de DEMOSTRACIÓN (precios y cupos ficticios) para probar la tienda mientras no exista el panel
 * de administración. Idempotente. No usar en producción con datos reales.
 */
export const DEMO_TICKETS: Record<string, { name: string; description: string; priceCents: number; capacity: number; sortOrder: number }[]> = {
  'la-vieja-escuela': [
    { name: 'General', description: 'Ingreso a la fiesta.', priceCents: 5_000, capacity: 300, sortOrder: 1 },
    { name: 'Preferencial', description: 'Ingreso y ubicación cerca de la pista.', priceCents: 10_000, capacity: 80, sortOrder: 2 },
  ],
  'aniversario-xxiv': [
    { name: 'General', description: 'Ingreso a la celebración.', priceCents: 8_000, capacity: 400, sortOrder: 1 },
    { name: 'Preferencial', description: 'Ingreso y mesa compartida.', priceCents: 15_000, capacity: 100, sortOrder: 2 },
  ],
};

export async function seedDemoTickets(db: AnyDb): Promise<number> {
  let n = 0;
  for (const [slug, types] of Object.entries(DEMO_TICKETS)) {
    const [event] = await db.select({ id: events.id }).from(events).where(eq(events.slug, slug));
    if (!event) continue;
    for (const t of types) {
      await db.insert(ticketTypes).values({ ...t, eventId: event.id }).onConflictDoNothing();
      n++;
    }
  }
  return n;
}

type DemoProduct = {
  slug: string; name: string; description: string; category: 'ropa' | 'accesorios'; priceCents: number; sortOrder: number;
  sizes: string[]; colors: string[]; stock: (size: string, color: string) => number;
};

/**
 * Productos de DEMOSTRACIÓN para la tienda de ropa y accesorios: nombres, precios y stock FICTICIOS, sin fotos
 * (el sitio muestra un marcador con el logo). Algunas tallas sin stock para ver el estado «Agotado». Idempotente.
 */
export const DEMO_PRODUCTS: DemoProduct[] = [
  { slug: 'polera-oficial', name: 'Polera oficial Mi Viejo', description: 'Polera de algodón con el logo de la agrupación al frente.', category: 'ropa', priceCents: 9_000, sortOrder: 1, sizes: ['S', 'M', 'L', 'XL'], colors: ['Negro', 'Blanco'], stock: (s, c) => (c === 'Blanco' && s === 'S' ? 0 : s === 'XL' ? 3 : 12) },
  { slug: 'poleron-caporal', name: 'Polerón caporal', description: 'Polerón con capucha, bordado del cascabel en la espalda.', category: 'ropa', priceCents: 22_000, sortOrder: 2, sizes: ['S', 'M', 'L', 'XL'], colors: ['Negro', 'Cobre'], stock: (s) => (s === 'S' ? 2 : 8) },
  { slug: 'chamarra-fraterno', name: 'Chamarra de fraterno', description: 'Chamarra rompevientos con el nombre de la fraternidad.', category: 'ropa', priceCents: 32_000, sortOrder: 3, sizes: ['M', 'L', 'XL'], colors: ['Negro'], stock: (s) => (s === 'M' ? 0 : 5) },
  { slug: 'gorra-bordada', name: 'Gorra bordada', description: 'Gorra ajustable con el logo bordado.', category: 'accesorios', priceCents: 7_000, sortOrder: 4, sizes: [''], colors: ['Negro', 'Cobre'], stock: () => 15 },
  { slug: 'tomatodo', name: 'Tomatodo Mi Viejo', description: 'Botella de acero de 750 ml para los ensayos.', category: 'accesorios', priceCents: 6_000, sortOrder: 5, sizes: [''], colors: ['Negro', 'Blanco'], stock: (_s, c) => (c === 'Blanco' ? 4 : 10) },
  { slug: 'llavero-cascabel', name: 'Llavero cascabel', description: 'Llavero metálico con un cascabel como los de las botas.', category: 'accesorios', priceCents: 2_500, sortOrder: 6, sizes: [''], colors: [''], stock: () => 40 },
];

export async function seedDemoProducts(db: AnyDb): Promise<number> {
  for (const p of DEMO_PRODUCTS) {
    const { sizes, colors, stock, ...data } = p;
    const [row] = await db.insert(products).values(data).onConflictDoNothing().returning({ id: products.id });
    if (!row) continue;
    let order = 0;
    for (const color of colors) for (const size of sizes) await db.insert(productVariants).values({ productId: row.id, size, color, stock: stock(size, color), sortOrder: order++ });
  }
  return DEMO_PRODUCTS.length;
}

export const hashPassword = (plain: string) => argon2.hash(plain, { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 });

/**
 * Carga inicial: eventos y noticias desde el contenido del sitio (public/content/contenido.json) y,
 * si se definen SEED_ADMIN_EMAIL y SEED_ADMIN_PASSWORD, el primer administrador. Es idempotente (no duplica).
 */
async function main(): Promise<void> {
  const env = z
    .object({ DATABASE_URL: z.string().min(1), SEED_DEMO_TICKETS: z.enum(['true', 'false']).optional(), SEED_DEMO_STORE: z.enum(['true', 'false']).optional(), SEED_ADMIN_EMAIL: z.string().optional(), SEED_ADMIN_PASSWORD: z.string().optional() })
    .parse(process.env);
  const pool = createPool({ DATABASE_URL: env.DATABASE_URL, DB_POOL_MAX: 1 });
  const db = drizzle(pool);
  try {
    const count = await seedContent(db);
    console.log(`Contenido: ${count.events} eventos y ${count.news} noticias.`);
    if (env.SEED_DEMO_TICKETS === 'true') console.log(`Entradas de demostración (precios ficticios): ${await seedDemoTickets(db)} tipos.`);
    if (env.SEED_DEMO_STORE === 'true') console.log(`Productos de demostración (datos ficticios): ${await seedDemoProducts(db)}.`);

    if (env.SEED_ADMIN_EMAIL && env.SEED_ADMIN_PASSWORD) {
      const email = z.email().parse(env.SEED_ADMIN_EMAIL.trim().toLowerCase());
      if (env.SEED_ADMIN_PASSWORD.length < 12) throw new Error('SEED_ADMIN_PASSWORD debe tener al menos 12 caracteres.');
      const passwordHash = await hashPassword(env.SEED_ADMIN_PASSWORD);
      await db.insert(users).values({ email, fullName: 'Administración Mi Viejo', passwordHash, role: 'admin', status: 'active' }).onConflictDoNothing();
      console.log(`Administrador listo: ${email}. Borra SEED_ADMIN_PASSWORD del entorno.`);
    } else {
      console.log('Sin SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD: no se creó administrador.');
    }
  } finally {
    await pool.end();
  }
}

if (require.main === module) main().catch((err) => {
  console.error('El seed falló:', err instanceof Error ? err.message : err);
  process.exit(1);
});

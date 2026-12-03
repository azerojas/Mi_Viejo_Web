import argon2 from 'argon2';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { createPool } from './database';
import { events, news, users } from './schema';

type AnyDb = PgDatabase<PgQueryResultHKT, Record<string, never>> | PgDatabase<PgQueryResultHKT, Record<string, unknown>>;
type Content = {
  eventos: { id: string; title: string; date: string; place: string; description: string; image?: string; category?: string; time?: string; address?: string }[];
  noticias: { id: string; title: string; summary: string; date: string; body: string; category: string; image?: string; caption?: string }[];
};

/** Eventos y noticias desde el contenido del sitio. Idempotente: no duplica lo que ya existe. */
export async function seedContent(db: AnyDb): Promise<{ events: number; news: number }> {
  const content = JSON.parse(readFileSync(resolve(__dirname, '../../../public/content/contenido.json'), 'utf8')) as Content;
  for (const e of content.eventos) {
    await db.insert(events).values({ slug: e.id, title: e.title, description: e.description, date: e.date || null, time: e.time || null, place: e.place, address: e.address || null, category: e.category || null, image: e.image || null }).onConflictDoNothing();
  }
  for (const n of content.noticias) {
    await db.insert(news).values({ slug: n.id, title: n.title, summary: n.summary, body: n.body, category: n.category, image: n.image || null, caption: n.caption || null, publishedAt: new Date(`${n.date}T12:00:00-04:00`) }).onConflictDoNothing();
  }
  return { events: content.eventos.length, news: content.noticias.length };
}

export const hashPassword = (plain: string) => argon2.hash(plain, { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 });

/**
 * Carga inicial: eventos y noticias desde el contenido del sitio (public/content/contenido.json) y,
 * si se definen SEED_ADMIN_EMAIL y SEED_ADMIN_PASSWORD, el primer administrador. Es idempotente (no duplica).
 */
async function main(): Promise<void> {
  const env = z
    .object({ DATABASE_URL: z.string().min(1), SEED_ADMIN_EMAIL: z.string().optional(), SEED_ADMIN_PASSWORD: z.string().optional() })
    .parse(process.env);
  const pool = createPool({ DATABASE_URL: env.DATABASE_URL, DB_POOL_MAX: 1 });
  const db = drizzle(pool);
  try {
    const count = await seedContent(db);
    console.log(`Contenido: ${count.events} eventos y ${count.news} noticias.`);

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

import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { z } from 'zod';
import { createPool } from './database';
import { MIGRATIONS_DIR } from './paths';

/** Aplica las migraciones pendientes. Se ejecuta en el despliegue, antes de arrancar la API. */
async function main(): Promise<void> {
  const env = z.object({ DATABASE_URL: z.string().min(1) }).parse(process.env);
  const pool = createPool({ DATABASE_URL: env.DATABASE_URL, DB_POOL_MAX: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder: MIGRATIONS_DIR });
    console.log('Migraciones aplicadas.');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Fallaron las migraciones:', err instanceof Error ? err.message : err);
  process.exit(1);
});

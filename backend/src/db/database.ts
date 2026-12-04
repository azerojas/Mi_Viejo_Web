import { Global, Inject, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import type { ExtractTablesWithRelations } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { PgDatabase, PgQueryResultHKT, PgTransaction } from 'drizzle-orm/pg-core';
import { Pool } from 'pg';
import { ENV, Env } from '../config/env';
import * as schema from './schema';

export type Schema = typeof schema;
/** Base de datos (node-postgres en producción, PGlite en las pruebas): mismo tipo para el código de negocio. */
export type Db = PgDatabase<PgQueryResultHKT, Schema>;
export type Tx = PgTransaction<PgQueryResultHKT, Schema, ExtractTablesWithRelations<Schema>>;
export type DbOrTx = Db | Tx;

export const DB = Symbol('DB');
export const DB_POOL = Symbol('DB_POOL');
export const InjectDb = () => Inject(DB);

/** Pool con límites: conexiones acotadas y consultas que no pueden colgarse (statement_timeout). */
export function createPool(env: Pick<Env, 'DATABASE_URL' | 'DB_POOL_MAX'>): Pool {
  const pool = new Pool({
    connectionString: env.DATABASE_URL,
    max: env.DB_POOL_MAX,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 10_000,
    idle_in_transaction_session_timeout: 15_000,
    application_name: 'mi-viejo-api',
  });
  pool.on('error', (err) => new Logger('Database').error({ err }, 'Error en una conexión inactiva del pool'));
  return pool;
}

/**
 * Solo desarrollo: `DATABASE_URL=pglite://memoria` levanta un PostgreSQL en memoria (PGlite), aplica las migraciones,
 * carga el contenido del sitio y entradas ficticias, y crea cuentas de demostración (administrador, miembro y fraterno).
 * Se carga de forma diferida: PGlite no se incluye en producción (y la configuración lo prohíbe allí).
 */
async function createMemoryDb(): Promise<{ db: Db; end: () => Promise<void> }> {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { PGlite } = require('@electric-sql/pglite') as typeof import('@electric-sql/pglite');
  const { drizzle: pglite } = require('drizzle-orm/pglite') as typeof import('drizzle-orm/pglite');
  const { migrate } = require('drizzle-orm/pglite/migrator') as typeof import('drizzle-orm/pglite/migrator');
  const { MIGRATIONS_DIR } = require('./paths') as typeof import('./paths');
  const { seedContent, seedDemoTickets, seedDemoProducts, hashPassword } = require('./seed') as typeof import('./seed');
  const client = new PGlite();
  await migrate(pglite(client), { migrationsFolder: MIGRATIONS_DIR });
  const db = pglite(client, { schema }) as unknown as Db;
  await seedContent(db);
  await seedDemoTickets(db);
  await seedDemoProducts(db);
  const demo = [
    { email: 'admin@miviejo.test', fullName: 'Administración (demo)', role: 'admin' as const },
    { email: 'fraterno@miviejo.test', fullName: 'Diego Flores (demo)', role: 'fraterno' as const },
  ];
  const passwordHash = await hashPassword('demo-mi-viejo-2026');
  for (const u of demo) await db.insert(schema.users).values({ ...u, passwordHash, status: 'active' }).onConflictDoNothing();
  new Logger('Database').warn('BD EN MEMORIA (solo desarrollo): se borra al cerrar. Cuentas demo: admin@ y fraterno@miviejo.test, clave «demo-mi-viejo-2026».');
  return { db, end: () => client.close() };
}

type Handle = { db: Db; end: () => Promise<void> };

@Global()
@Module({
  providers: [
    {
      provide: DB_POOL,
      inject: [ENV],
      useFactory: async (env: Env): Promise<Handle> => {
        if (env.DATABASE_URL.startsWith('pglite://')) return createMemoryDb();
        const pool = createPool(env);
        return { db: drizzle(pool, { schema }) as unknown as Db, end: () => pool.end() };
      },
    },
    { provide: DB, inject: [DB_POOL], useFactory: (h: Handle) => h.db },
  ],
  exports: [DB],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(DB_POOL) private readonly handle: Handle) {}
  async onApplicationShutdown(): Promise<void> {
    await this.handle.end();
  }
}

/** Código de error de PostgreSQL, venga directo o envuelto por Drizzle. */
export const pgCode = (error: unknown): string | undefined =>
  (error as { code?: string })?.code ?? (error as { cause?: { code?: string } })?.cause?.code;

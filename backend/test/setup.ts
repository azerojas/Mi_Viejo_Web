import 'reflect-metadata';
import { PGlite } from '@electric-sql/pglite';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import argon2 from 'argon2';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { ENV, loadEnv, type Env } from '../src/config/env';
import { DB, DB_POOL, type Db } from '../src/db/database';
import { MIGRATIONS_DIR } from '../src/db/paths';
import * as schema from '../src/db/schema';
import { MailerService } from '../src/infra/mailer';
import { JobQueue } from '../src/infra/queue';

export const TEST_ENV: Env = loadEnv({
  NODE_ENV: 'test',
  DATABASE_URL: 'pglite://memoria',
  JWT_SECRET: 'x'.repeat(48),
  IP_HASH_SECRET: 'y'.repeat(48),
  CORS_ORIGINS: 'http://localhost:4200',
  FRONTEND_URL: 'http://localhost:4200',
  COOKIE_SECURE: 'false',
});

export interface TestApp { app: INestApplication; db: Db; mailer: MailerService; queue: JobQueue; close: () => Promise<void> }

/** App completa (mismos módulos, guards y configuración HTTP que producción) sobre un PostgreSQL real en memoria (PGlite). */
export async function createTestApp(): Promise<TestApp> {
  const client = new PGlite();
  const db = drizzle(client, { schema }) as unknown as Db;
  await migrate(drizzle(client), { migrationsFolder: MIGRATIONS_DIR });
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ENV).useValue(TEST_ENV)
    .overrideProvider(DB_POOL).useValue({ end: async () => undefined })
    .overrideProvider(DB).useValue(db)
    .compile();
  const app = moduleRef.createNestApplication({ bodyParser: false });
  configureApp(app, TEST_ENV);
  await app.init();
  return { app, db, mailer: app.get(MailerService), queue: app.get(JobQueue), close: async () => { await app.close(); await client.close(); } };
}

const HASH = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;
export async function createUser(db: Db, data: { email: string; password?: string; role?: 'member' | 'guide' | 'admin' | 'fraterno'; status?: 'invited' | 'active' | 'disabled' | 'unverified'; fullName?: string }) {
  const [u] = await db.insert(schema.users).values({
    email: data.email, fullName: data.fullName ?? 'Persona de Prueba', role: data.role ?? 'member', status: data.status ?? 'active',
    passwordHash: data.password ? await argon2.hash(data.password, HASH) : null,
  }).returning();
  return u;
}

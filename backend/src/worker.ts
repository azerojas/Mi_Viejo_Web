import 'reflect-metadata';
import { Worker } from 'bullmq';
import { drizzle } from 'drizzle-orm/node-postgres';
import { loadEnv } from './config/env';
import { createPool, type Db } from './db/database';
import * as schema from './db/schema';
import { MailerService, type MailTemplate } from './infra/mailer';
import { QUEUE_NAME } from './infra/queue';
import { TokenService } from './modules/auth/token.service';

/**
 * Proceso consumidor: envía los correos de la cola con reintentos (BullMQ) y limpia tokens vencidos cada hora.
 * Se escala aparte de la API: un pico de correos no frena las respuestas.
 */
async function main(): Promise<void> {
  const env = loadEnv();
  if (!env.REDIS_URL) throw new Error('El worker necesita REDIS_URL.');
  const mailer = new MailerService(env);
  const pool = createPool({ DATABASE_URL: env.DATABASE_URL, DB_POOL_MAX: 2 });
  const tokens = new TokenService(env, drizzle(pool, { schema }) as unknown as Db);

  const worker = new Worker<MailTemplate>(QUEUE_NAME, (job) => mailer.send(job.data), { connection: { url: env.REDIS_URL }, concurrency: 5 });
  worker.on('failed', (job, err) => console.error(`Correo ${job?.name} falló (intento ${job?.attemptsMade}): ${err.message}`));

  const purge = () => tokens.purge().catch((err) => console.error('Limpieza de tokens falló:', err.message));
  const timer = setInterval(purge, 60 * 60 * 1000);
  void purge();
  console.log('Worker listo.');

  const stop = async () => {
    clearInterval(timer);
    await worker.close();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

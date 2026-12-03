import { Inject, Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { Queue } from 'bullmq';
import { ENV, Env } from '../config/env';
import { MailerService, MailTemplate } from './mailer';

export const QUEUE_NAME = 'mail';
export const JOB_OPTIONS = { attempts: 5, backoff: { type: 'exponential' as const, delay: 5_000 }, removeOnComplete: 1_000, removeOnFail: 5_000 };

/**
 * Productor de trabajos (patrón productor/consumidor). Con Redis, los correos van a BullMQ y los procesa
 * `worker.ts` aparte, con reintentos. Sin Redis (desarrollo), se procesan en este proceso tras responder.
 * Así la petición del usuario nunca espera al servidor de correo.
 */
@Injectable()
export class JobQueue implements OnApplicationShutdown {
  private readonly log = new Logger('JobQueue');
  private readonly queue: Queue | null;
  private readonly pending = new Set<Promise<void>>();

  constructor(@Inject(ENV) env: Env, private readonly mailer: MailerService) {
    this.queue = env.REDIS_URL ? new Queue(QUEUE_NAME, { connection: { url: env.REDIS_URL }, defaultJobOptions: JOB_OPTIONS }) : null;
  }

  async mail(mail: MailTemplate): Promise<void> {
    if (this.queue) {
      await this.queue.add(mail.template, mail);
      return;
    }
    const job = this.runInline(mail).finally(() => this.pending.delete(job));
    this.pending.add(job);
  }

  /** Espera los trabajos en memoria (pruebas y apagado ordenado). */
  async drain(): Promise<void> {
    await Promise.all([...this.pending]);
  }

  private async runInline(mail: MailTemplate): Promise<void> {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await this.mailer.send(mail);
        return;
      } catch (err) {
        if (attempt === 3) this.log.error({ err, template: mail.template }, 'No se pudo enviar el correo');
        else await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
      }
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await this.drain();
    await this.queue?.close();
  }
}

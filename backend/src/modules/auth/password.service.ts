import { Injectable, OnModuleInit } from '@nestjs/common';
import argon2 from 'argon2';

/** Argon2id con parámetros de OWASP (19 MiB, 2 iteraciones). */
const OPTIONS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;
/**
 * Máximo de hashes simultáneos por instancia. Cada uno usa ~19 MiB: sin tope, 1000 ingresos a la vez pedirían ~19 GB
 * y tumbarían el proceso. Con tope, el resto espera en cola unos milisegundos.
 */
const MAX_CONCURRENT = 8;

class Semaphore {
  private active = 0;
  private readonly queue: (() => void)[] = [];
  constructor(private readonly max: number) {}
  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) await new Promise<void>((r) => this.queue.push(r));
    this.active++;
    try {
      return await fn();
    } finally {
      this.active--;
      this.queue.shift()?.();
    }
  }
}

@Injectable()
export class PasswordService implements OnModuleInit {
  /** Hash de relleno: cuando el correo no existe se verifica igual, para que el tiempo de respuesta no lo delate. */
  private dummy = '';
  private readonly slots = new Semaphore(MAX_CONCURRENT);

  async onModuleInit(): Promise<void> {
    this.dummy = await argon2.hash('relleno-para-igualar-tiempos', OPTIONS);
  }

  hash(plain: string): Promise<string> {
    return this.slots.run(() => argon2.hash(plain, OPTIONS));
  }

  async verify(hash: string | null | undefined, plain: string): Promise<boolean> {
    try {
      return (await this.slots.run(() => argon2.verify(hash || this.dummy, plain))) && !!hash;
    } catch {
      return false;
    }
  }
}

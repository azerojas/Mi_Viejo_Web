import { Inject, Injectable, Logger } from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS } from './redis';

/**
 * Caché bajo demanda (cache-aside) con invalidación por versión:
 * cambiar la versión de un espacio («events», «news») invalida todas sus claves sin recorrerlas.
 * Si Redis falla, se consulta la fuente: la caché nunca rompe una respuesta.
 */
@Injectable()
export class CacheService {
  private readonly log = new Logger('Cache');
  private readonly memory = new Map<string, { value: string; expires: number }>();

  constructor(@Inject(REDIS) private readonly redis: Redis | null) {}

  async wrap<T>(space: string, key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
    const full = `c:${space}:${await this.version(space)}:${key}`;
    const hit = await this.get(full);
    if (hit !== undefined) return JSON.parse(hit) as T;
    const value = await load();
    await this.set(full, JSON.stringify(value), ttlSeconds);
    return value;
  }

  async invalidate(space: string): Promise<void> {
    try {
      if (this.redis) await this.redis.incr(`v:${space}`);
      else {
        const v = Number(this.memory.get(`v:${space}`)?.value ?? 0) + 1;
        this.memory.set(`v:${space}`, { value: String(v), expires: Infinity });
      }
    } catch (err) {
      this.log.warn({ err }, 'No se pudo invalidar la caché');
    }
  }

  private async version(space: string): Promise<string> {
    try {
      return this.redis ? ((await this.redis.get(`v:${space}`)) ?? '0') : (this.memory.get(`v:${space}`)?.value ?? '0');
    } catch {
      return 'x';
    }
  }

  private async get(key: string): Promise<string | undefined> {
    try {
      if (this.redis) return (await this.redis.get(key)) ?? undefined;
      const e = this.memory.get(key);
      if (!e || e.expires < Date.now()) return undefined;
      return e.value;
    } catch {
      return undefined;
    }
  }

  private async set(key: string, value: string, ttl: number): Promise<void> {
    try {
      if (this.redis) await this.redis.set(key, value, 'EX', ttl);
      else {
        if (this.memory.size > 5_000) this.memory.clear();
        this.memory.set(key, { value, expires: Date.now() + ttl * 1000 });
      }
    } catch {
      /* la caché es opcional */
    }
  }
}

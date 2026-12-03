import type { ThrottlerStorage } from '@nestjs/throttler';
import type Redis from 'ioredis';

type Record = { totalHits: number; timeToExpire: number; isBlocked: boolean; timeToBlockExpire: number };

/**
 * Almacenamiento de límites en Redis: el conteo es compartido entre todas las instancias de la API
 * (con almacenamiento en memoria, cada instancia contaría por separado y el límite real se multiplicaría).
 */
export class RedisThrottlerStorage implements ThrottlerStorage {
  private static readonly SCRIPT = `
    local hits = redis.call('INCR', KEYS[1])
    if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
    local ttl = redis.call('PTTL', KEYS[1])
    local blockTtl = redis.call('PTTL', KEYS[2])
    if blockTtl <= 0 and hits > tonumber(ARGV[2]) then
      redis.call('SET', KEYS[2], '1', 'PX', ARGV[3]); blockTtl = tonumber(ARGV[3])
    end
    return { hits, ttl, blockTtl }`;

  constructor(private readonly redis: Redis) {}

  async increment(key: string, ttl: number, limit: number, blockDuration: number, name: string): Promise<Record> {
    const [hits, ttlMs, blockMs] = (await this.redis.eval(RedisThrottlerStorage.SCRIPT, 2, `t:${name}:${key}`, `tb:${name}:${key}`, ttl, limit, blockDuration || ttl)) as number[];
    const isBlocked = blockMs > 0;
    return { totalHits: hits, timeToExpire: Math.ceil(Math.max(ttlMs, 0) / 1000), isBlocked, timeToBlockExpire: isBlocked ? Math.ceil(blockMs / 1000) : 0 };
  }
}

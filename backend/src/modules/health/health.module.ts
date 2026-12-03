import { Controller, Get, HttpException, HttpStatus, Inject, Module } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { sql } from 'drizzle-orm';
import type Redis from 'ioredis';
import { Public } from '../../common/auth.decorators';
import { InjectDb, type Db } from '../../db/database';
import { REDIS } from '../../infra/redis';

/** `/health`: el proceso vive. `/health/ready`: puede atender (BD y Redis responden). Los usa el balanceador. */
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(@InjectDb() private readonly db: Db, @Inject(REDIS) private readonly redis: Redis | null) {}

  @Get()
  live() {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready() {
    const checks: Record<string, 'ok' | 'down'> = {};
    checks.database = await this.db.execute(sql`select 1`).then(() => 'ok' as const, () => 'down' as const);
    if (this.redis) checks.redis = await this.redis.ping().then(() => 'ok' as const, () => 'down' as const);
    if (Object.values(checks).includes('down')) throw new HttpException({ code: 'not_ready', message: 'Servicio no disponible.', details: checks }, HttpStatus.SERVICE_UNAVAILABLE);
    return { status: 'ok', checks };
  }
}

@Module({ controllers: [HealthController] })
export class HealthModule {}

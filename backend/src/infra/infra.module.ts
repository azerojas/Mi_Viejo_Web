import { Global, Module } from '@nestjs/common';
import { CacheService } from './cache';
import { MailerService } from './mailer';
import { JobQueue } from './queue';
import { RedisModule } from './redis';

@Global()
@Module({
  imports: [RedisModule],
  providers: [CacheService, MailerService, JobQueue],
  exports: [RedisModule, CacheService, MailerService, JobQueue],
})
export class InfraModule {}

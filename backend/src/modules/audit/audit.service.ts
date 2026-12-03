import { Injectable, Logger } from '@nestjs/common';
import { InjectDb, type Db, type DbOrTx } from '../../db/database';
import { auditLogs } from '../../db/schema';

export interface AuditEntry {
  actorId?: string | null;
  action: string;
  entity?: string;
  entityId?: string;
  meta?: Record<string, unknown>;
  ip?: string;
}

/** Registro de auditoría. Dentro de una transacción se guarda junto con el cambio; fuera, nunca bloquea la respuesta. */
@Injectable()
export class AuditService {
  private readonly log = new Logger('Audit');
  constructor(@InjectDb() private readonly db: Db) {}

  async record(entry: AuditEntry, tx: DbOrTx = this.db): Promise<void> {
    const ip = entry.ip && /^[0-9a-f.:]+$/i.test(entry.ip) ? entry.ip.replace(/^::ffff:/, '') : null;
    try {
      await tx.insert(auditLogs).values({ ...entry, ip });
    } catch (err) {
      if (tx !== this.db) throw err;
      this.log.error({ err, action: entry.action }, 'No se pudo registrar la auditoría');
    }
  }
}

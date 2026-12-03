import { PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';

/** Valida y normaliza la entrada con un esquema Zod (DTO). Los campos desconocidos se descartan. */
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}
  transform(value: unknown): T {
    return this.schema.parse(value);
  }
}

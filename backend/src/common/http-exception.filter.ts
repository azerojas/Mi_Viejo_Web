import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { ZodError } from 'zod';

type Body = { code: string; message: string; details?: unknown; requestId?: string };

/**
 * Respuesta de error uniforme `{ code, message, details?, requestId }`.
 * Los errores inesperados nunca exponen trazas ni SQL: se registran completos y el cliente recibe un mensaje genérico.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly log = new Logger('Errors');

  catch(error: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { id?: string }>();
    const [status, body] = this.map(error);
    if (status >= 500) this.log.error({ err: error, requestId: req.id }, 'Error no controlado');
    res.status(status).json({ ...body, requestId: req.id });
  }

  private map(error: unknown): [number, Body] {
    if (error instanceof ZodError) {
      const details = error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      return [HttpStatus.BAD_REQUEST, { code: 'validation_error', message: 'Revisa los datos enviados.', details }];
    }
    if (error instanceof ThrottlerException) {
      return [HttpStatus.TOO_MANY_REQUESTS, { code: 'too_many_requests', message: 'Demasiados intentos. Espera un momento y vuelve a intentarlo.' }];
    }
    if (error instanceof HttpException) {
      const status = error.getStatus();
      const r = error.getResponse();
      if (typeof r === 'object' && r && 'code' in r) return [status, r as Body];
      const message = typeof r === 'string' ? r : status === 404 ? 'Ruta no encontrada.' : 'Solicitud inválida.';
      return [status, { code: status === 404 ? 'not_found' : 'http_error', message }];
    }
    // Errores del lector de cuerpos de Express (JSON mal formado, cuerpo demasiado grande).
    const parser = error as { type?: string; status?: number };
    if (typeof parser?.type === 'string' && typeof parser.status === 'number' && parser.status >= 400 && parser.status < 500) {
      if (parser.status === 413) return [413, { code: 'payload_too_large', message: 'La solicitud es demasiado grande.' }];
      return [parser.status, { code: 'invalid_body', message: 'El cuerpo de la solicitud no es válido.' }];
    }
    // Restricciones de PostgreSQL que llegan hasta aquí: conflicto, no error interno.
    const pg = (error as { code?: string; cause?: { code?: string } })?.cause?.code ?? (error as { code?: string })?.code;
    if (pg === '23505') return [HttpStatus.CONFLICT, { code: 'duplicate', message: 'Ese registro ya existe.' }];
    if (pg === '23514' || pg === '23503') return [HttpStatus.CONFLICT, { code: 'constraint', message: 'La operación no cumple las reglas de los datos.' }];
    return [HttpStatus.INTERNAL_SERVER_ERROR, { code: 'internal_error', message: 'Ocurrió un error inesperado. Inténtalo de nuevo.' }];
  }
}

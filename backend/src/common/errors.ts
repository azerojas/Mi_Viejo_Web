import { HttpException, HttpStatus } from '@nestjs/common';

/** Error de la API con un código estable que el frontend puede interpretar. */
export class ApiError extends HttpException {
  constructor(status: HttpStatus, readonly code: string, message: string, readonly details?: unknown) {
    super({ code, message, details }, status);
  }
}

export const NotFound = (what = 'Recurso') => new ApiError(HttpStatus.NOT_FOUND, 'not_found', `${what} no encontrado.`);
export const Conflict = (code: string, message: string) => new ApiError(HttpStatus.CONFLICT, code, message);
export const Forbidden = (message = 'No tienes permiso para esta acción.') => new ApiError(HttpStatus.FORBIDDEN, 'forbidden', message);
export const Unauthorized = (message = 'Necesitas iniciar sesión.') => new ApiError(HttpStatus.UNAUTHORIZED, 'unauthorized', message);
export const BadRequest = (code: string, message: string) => new ApiError(HttpStatus.BAD_REQUEST, code, message);

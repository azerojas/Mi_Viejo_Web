import type { Request } from 'express';

/** IP del cliente según `trust proxy` de Express (no lee cabeceras a ciegas). */
export const clientIp = (req: Request): string => req.ip ?? req.socket.remoteAddress ?? 'unknown';
export const userAgent = (req: Request): string => (req.headers['user-agent'] ?? '').slice(0, 255);

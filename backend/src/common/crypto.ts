import { createHash, createHmac, randomBytes } from 'node:crypto';

/** Token aleatorio de 256 bits, apto para URL. */
export const randomToken = (): string => randomBytes(32).toString('base64url');
/** Los tokens se guardan solo como SHA-256: tienen alta entropía, no necesitan un hash lento. */
export const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');
/** Hash con pimienta para datos personales que solo se comparan (IP). */
export const hmac = (secret: string, value: string): string => createHmac('sha256', secret).update(value).digest('hex');

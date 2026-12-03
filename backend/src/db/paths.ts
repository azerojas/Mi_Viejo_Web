import { resolve } from 'node:path';

/** Carpeta de migraciones SQL (funciona desde src/ en pruebas y desde dist/ compilado). */
export const MIGRATIONS_DIR = resolve(__dirname, '../../src/db/migrations');

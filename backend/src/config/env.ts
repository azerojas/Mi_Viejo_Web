import { z } from 'zod';

const bool = z.enum(['true', 'false']).transform((v) => v === 'true');
const secret = z.string().min(32, 'debe tener al menos 32 caracteres');

/** Esquema de configuración: la app no arranca si falta algo o es inválido (falla rápido y explícito). */
const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
    DATABASE_URL: z.string().min(1),
    DB_POOL_MAX: z.coerce.number().int().min(1).max(200).default(20),
    REDIS_URL: z.string().optional().transform((v) => v || undefined),
    JWT_SECRET: secret,
    IP_HASH_SECRET: secret,
    CORS_ORIGINS: z.string().default('http://localhost:4200').transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean)),
    FRONTEND_URL: z.url().default('http://localhost:4200'),
    COOKIE_SECURE: bool.default(true),
    COOKIE_SAMESITE: z.enum(['strict', 'lax', 'none']).default('strict'),
    SMTP_HOST: z.string().optional().transform((v) => v || undefined),
    SMTP_PORT: z.coerce.number().int().default(587),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    MAIL_FROM: z.string().default('Caporales Mi Viejo <no-responder@miviejo.bo>'),
    /** Proveedor de pago. Por ahora solo el simulado; el real se agrega como otro adaptador de PaymentProvider. */
    PAYMENT_PROVIDER: z.enum(['simulated']).default('simulated'),
    /** En producción el pago simulado regala entradas: solo se permite si se activa a propósito (demostraciones). */
    ALLOW_SIMULATED_PAYMENTS: bool.default(false),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    if (env.DATABASE_URL.startsWith('pglite://')) ctx.addIssue({ code: 'custom', path: ['DATABASE_URL'], message: 'la BD en memoria no se permite en producción' });
    if (!env.COOKIE_SECURE) ctx.addIssue({ code: 'custom', path: ['COOKIE_SECURE'], message: 'debe ser true en producción' });
    if (!env.REDIS_URL) ctx.addIssue({ code: 'custom', path: ['REDIS_URL'], message: 'es obligatorio en producción (límites y colas compartidos entre instancias)' });
    if (!env.SMTP_HOST) ctx.addIssue({ code: 'custom', path: ['SMTP_HOST'], message: 'es obligatorio en producción' });
    if (env.PAYMENT_PROVIDER === 'simulated' && !env.ALLOW_SIMULATED_PAYMENTS) ctx.addIssue({ code: 'custom', path: ['PAYMENT_PROVIDER'], message: 'el pago simulado entrega entradas sin cobrar: configura un proveedor real o ALLOW_SIMULATED_PAYMENTS=true solo para una demostración' });
    if (env.CORS_ORIGINS.some((o) => o === '*')) ctx.addIssue({ code: 'custom', path: ['CORS_ORIGINS'], message: 'no admite *' });
  })
  .refine((env) => env.COOKIE_SAMESITE !== 'none' || env.COOKIE_SECURE, { path: ['COOKIE_SAMESITE'], message: 'none exige COOKIE_SECURE=true' });

export type Env = z.infer<typeof EnvSchema>;
export const ENV = Symbol('ENV');

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    // Solo nombres de variables y motivos: nunca los valores (pueden ser secretos).
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Configuración inválida:\n${lines}`);
  }
  return Object.freeze(parsed.data);
}

/**
 * ¿Puede este origen usar la API desde el navegador? En producción, solo la lista CORS_ORIGINS; en desarrollo, además
 * cualquier puerto de este equipo (ng serve, vistas previas del editor). Lo usan CORS y la defensa CSRF por igual.
 */
export function allowedOrigin(env: Pick<Env, 'CORS_ORIGINS' | 'NODE_ENV'>, origin: string): boolean {
  return env.CORS_ORIGINS.includes(origin) || (env.NODE_ENV === 'development' && /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/.test(origin));
}

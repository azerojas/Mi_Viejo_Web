import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { allowedOrigin, type Env } from './config/env';

/** Configuración HTTP compartida por el servidor real y las pruebas (se prueba exactamente lo que se despliega). */
export function configureApp(app: INestApplication, env: Env): void {
  const http = app as NestExpressApplication;
  http.set('trust proxy', env.TRUST_PROXY);
  http.disable('x-powered-by');
  http.set('query parser', 'simple');
  app.setGlobalPrefix('api/v1');
  app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }, crossOriginResourcePolicy: { policy: 'same-site' } }));
  // Cuerpos pequeños: ninguna ruta necesita más de 100 kB.
  app.use(json({ limit: '100kb' }));
  app.use(urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser());
  app.enableCors({
    // En desarrollo se acepta además cualquier puerto de este equipo (ng serve, vistas previas del editor); en producción, solo la lista.
    origin: (origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) =>
      cb(null, !origin || allowedOrigin(env, origin)),
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Request-Id', 'Idempotency-Key'],
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
    maxAge: 600,
  });
  app.enableShutdownHooks();
}

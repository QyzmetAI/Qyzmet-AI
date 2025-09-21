// Короткие RU‑комментарии: единая регистрация secure headers и CORS
import { Logger } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';

import { AppConfigService } from '../../config/config.module';

export async function registerSecurity(app: NestFastifyApplication, config: AppConfigService, logger: Logger): Promise<void> {
  // Helmet: базовые заголовки безопасности
  await app.register(helmet as any, {
    // LO headless и Socket.IO требуют послаблений для COEP/COEP
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: {
      // Минимальный CSP (API, без inline)
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        frameAncestors: ["'self'"],
        baseUri: ["'self'"],
      },
    },
    referrerPolicy: { policy: 'no-referrer' },
  });

  // CORS: белый список из конфигурации
  const allowedOrigins = new Set(config.corsOrigins.map((origin) => origin.toLowerCase()));
  const allowDevFallback = process.env.NODE_ENV !== 'production';

  const isDevLocalhost = (origin: string): boolean => {
    if (!allowDevFallback) {
      return false;
    }

    try {
      const url = new URL(origin);
      const hostname = url.hostname.toLowerCase();
      const port = url.port ? Number.parseInt(url.port, 10) : null;

      if (!Number.isFinite(port) && url.port !== '') {
        return false;
      }

      const isLocalhostHost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
      if (!isLocalhostHost) {
        return false;
      }

      if (port === null) {
        return true;
      }

      return port >= 3000 && port <= 3100; // dev-сервер Next ищет свободный порт в этом диапазоне
    } catch {
      return false;
    }
  };

  await app.register(cors as any, {
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      if (!origin) {
        return callback(null, true);
      }

      const normalized = origin.toLowerCase();
      if (allowedOrigins.size === 0 || allowedOrigins.has(normalized) || isDevLocalhost(normalized)) {
        return callback(null, true);
      }

      logger.warn(`CORS blocked for origin: ${origin}`);
      return callback(null, false);
    },
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    maxAge: 600,
    optionsSuccessStatus: 204,
  });
}

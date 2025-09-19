// Короткие RU‑комментарии: единая регистрация secure headers и CORS
import { Logger } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';

import { AppConfigService } from '../../config/config.module';

export async function registerSecurity(app: NestFastifyApplication, config: AppConfigService, logger: Logger): Promise<void> {
  // Helmet: базовые заголовки безопасности
  await app.register(helmet, {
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
  await app.register(cors, {
    origin: (origin, callback) => {
      if (!origin) {
        return callback(null, true);
      }

      if (config.corsOrigins.length === 0 || config.corsOrigins.includes(origin)) {
        return callback(null, true);
      }

      logger.warn(`CORS blocked for origin: ${origin}`);
      return callback(new Error('Origin not allowed'), false);
    },
    credentials: true,
  });
}


import 'reflect-metadata';
import './telemetry/otel'; // телеметрия (безопасная инициализация)

import { Logger, ValidationPipe, VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { AppModule } from './app.module';
import { AppConfigService } from './config/config.module';
import { PrismaService } from './db/prisma.service';
import { registerSecurity } from './common/security/headers';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: false }),
    { bufferLogs: true },
  );

  const config = app.get(AppConfigService);
  const prismaService = app.get(PrismaService);
  await prismaService.enableShutdownHooks(app);

  await registerSecurity(app, config, logger);

  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
      stopAtFirstError: true,
      forbidUnknownValues: true,
    }),
  );

  // Метрики p95 для HTTP (без учёта /v1/llm/ask)
  // Лёгкая реализация без зависимостей: окно последних N замеров
  const fastify = app.getHttpAdapter().getInstance();
  const WINDOW = 500;
  const durations: number[] = [];
  const pushDuration = (ms: number) => {
    durations.push(ms);
    if (durations.length > WINDOW) durations.shift();
  };
  const p95 = (items: number[]) => {
    if (items.length === 0) return 0;
    const sorted = [...items].sort((a, b) => a - b);
    const idx = Math.floor(0.95 * (sorted.length - 1));
    return sorted[idx];
  };

  fastify.addHook('onRequest', (req: any, _reply: any, done: () => void) => {
    (req as any)._startedAt = process.hrtime.bigint();
    done();
  });

  fastify.addHook('onResponse', (req: any, _reply: any, done: () => void) => {
    try {
      const started: bigint | undefined = (req as any)._startedAt;
      const url: string = typeof req.url === 'string' ? req.url : '';
      if (started && !url.includes('/v1/llm/ask')) {
        const diff = process.hrtime.bigint() - started;
        const ms = Number(diff) / 1_000_000;
        pushDuration(ms);
      }
    } catch {
      // no-op
    }
    done();
  });

  // Периодический лог p95 (исключая время модели)
  setInterval(() => {
    const value = p95(durations);
    logger.log(`HTTP p95 (без модели): ${value.toFixed(0)}мс`);
  }, 60_000).unref();

  if (config.swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('QyzmetAI API')
      .setDescription('REST API for QyzmetAI')
      .setVersion('1.0.0')
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, document, {
      jsonDocumentUrl: 'docs/json',
    });
  }

  // /metrics для Prometheus (динамический импорт, чтобы не падать без зависимостей)
  try {
    const fastify = app.getHttpAdapter().getInstance();
    const prom = await import('prom-client');
    prom.collectDefaultMetrics({ prefix: 'qyzmet_api_' });

    fastify.get('/metrics', async (_req: any, reply: any) => {
      reply.header('Content-Type', prom.register.contentType);
      return prom.register.metrics();
    });
  } catch {
    // prom-client не установлен — метрики отключены
  }

  const port = config.port;
  await app.listen({ port, host: '0.0.0.0' });
  logger.log(`API started on port ${port}`);

  // Корректное завершение HTTP/WS
  const shutdown = (signal: string) => {
    if ((app as any)._closing) return;
    (app as any)._closing = true;
    logger.warn(`Получен сигнал ${signal}. Завершение...`);

    const forceTimer = setTimeout(() => {
      logger.error('Завершение по таймауту');
      process.exit(1);
    }, 15_000);
    forceTimer.unref();

    app
      .close()
      .then(() => {
        logger.log('Сервер остановлен корректно');
        process.exit(0);
      })
      .catch((err) => {
        logger.error('Ошибка при остановке', err?.stack);
        process.exit(1);
      });
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((error) => {
  console.error('Failed to start API', error);
  process.exit(1);
});

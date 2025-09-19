import 'reflect-metadata';
import './telemetry/otel'; // телеметрия (безопасная инициализация)

import { Logger, ValidationPipe, VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { AppModule } from './app.module';
import { AppConfigService } from './config/config.module';
import { PrismaService } from './db/prisma.service';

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

  await app.register(helmet, { crossOriginEmbedderPolicy: false });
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
}

bootstrap().catch((error) => {
  console.error('Failed to start API', error);
  process.exit(1);
});

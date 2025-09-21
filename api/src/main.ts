import 'reflect-metadata';
import './telemetry/otel'; // телеметрия (безопасная инициализация)

import { Logger, ValidationPipe, VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import net from 'node:net';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { AppModule } from './app.module';
import { AppConfigService } from './config/config.module';
import { PrismaService } from './db/prisma.service';
import { registerSecurity } from './common/security/headers';
import { AuthService } from './modules/auth/auth.service';
import { UsersService } from './modules/users/users.service';

async function ensureDevAdminUser(
  usersService: UsersService,
  authService: AuthService,
  config: AppConfigService,
  logger: Logger,
): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    return;
  }

  const { username, password, fullName, email, iin, forceReset } = config.devAdmin;
  const normalizedUsername = username.trim();

  if (!normalizedUsername || !password) {
    logger.warn('Пропущено создание dev-админа: не заданы DEV_ADMIN_USERNAME/DEV_ADMIN_PASSWORD');
    return;
  }

  try {
    const existing = await usersService.getUserByUsername(normalizedUsername);

    if (!existing) {
      const passwordHash = await authService.hashPassword(password);
      await usersService.createUser({
        username: normalizedUsername,
        passwordHash,
        fullName,
        iin,
        email,
        role: UserRole.ADMIN,
      });
      logger.warn(`Создан dev-админ "${normalizedUsername}" для локальной разработки.`);
      return;
    }

    const updates: Parameters<UsersService['updateUser']>[1] = {};
    let shouldUpdate = false;

    if (existing.role !== UserRole.ADMIN) {
      updates.role = UserRole.ADMIN;
      shouldUpdate = true;
    }

    if (fullName && existing.fullName !== fullName) {
      updates.fullName = fullName;
      shouldUpdate = true;
    }

    if (email && existing.email !== email.toLowerCase()) {
      updates.email = email;
      shouldUpdate = true;
    }

    if (!existing.passwordHash || forceReset) {
      updates.passwordHash = await authService.hashPassword(password);
      shouldUpdate = true;
    }

    if (shouldUpdate) {
      await usersService.updateUser(existing.id, updates);
      logger.warn(`Обновлён dev-админ "${normalizedUsername}" (forceReset=${forceReset}).`);
    }
  } catch (error) {
    logger.error('Не удалось подготовить dev-админа', error as Error);
  }
}

async function isPortAvailable(port: number, host: string): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();

    server.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE' || error.code === 'EACCES') {
        resolve(false);
      } else {
        resolve(false);
      }
    });

    server.once('listening', () => {
      server.close(() => resolve(true));
    });

    server.listen({ port, host });
  });
}

async function findAvailablePort(preferred: number, host: string, logger: Logger): Promise<number> {
  const maxAttempts = 20;

  for (let offset = 0; offset < maxAttempts; offset += 1) {
    const candidate = preferred + offset;
    // eslint-disable-next-line no-await-in-loop
    if (await isPortAvailable(candidate, host)) {
      if (candidate !== preferred) {
        logger.warn(`Порт ${preferred} занят, переключаю API на ${candidate}`);
      }
      return candidate;
    }
  }

  throw new Error(`Не удалось подобрать свободный порт начиная с ${preferred}`);
}

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: false }),
    { bufferLogs: true },
  );

  const config = app.get(AppConfigService);
  const prismaService = app.get(PrismaService);
  const usersService = app.get(UsersService);
  const authService = app.get(AuthService);
  await prismaService.enableShutdownHooks(app);

  await registerSecurity(app, config, logger);
  await ensureDevAdminUser(usersService, authService, config, logger);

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

  const host = '0.0.0.0';
  const desiredPort = config.port;
  const port = await findAvailablePort(desiredPort, host, logger);

  await app.listen({ port, host });
  logger.log(`API started on port ${port}`);

  await writeRuntimeMetadata({ host, port, desiredPort, logger });

  // Корректное завершение HTTP/WS
  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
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

interface RuntimeMetadataParams {
  host: string;
  port: number;
  desiredPort: number;
  logger: Logger;
}

async function writeRuntimeMetadata({ host, port, desiredPort, logger }: RuntimeMetadataParams): Promise<void> {
  const payload = {
    api: {
      host: host === '0.0.0.0' ? '127.0.0.1' : host,
      port,
      desiredPort,
      updatedAt: new Date().toISOString(),
    },
  };

  const projectRoot = process.cwd();
  const candidateRoots = new Set<string>([projectRoot]);
  const parentDir = path.resolve(projectRoot, '..');
  if (parentDir !== projectRoot) {
    candidateRoots.add(parentDir);
  }

  const serialization = JSON.stringify(payload, null, 2);
  let wroteSuccessfully = false;
  const errors: string[] = [];

  for (const root of candidateRoots) {
    try {
      const devstackDir = path.join(root, '.devstack');
      await mkdir(devstackDir, { recursive: true });
      const runtimeFile = path.join(devstackDir, 'runtime.json');
      await writeFile(runtimeFile, serialization, { encoding: 'utf8' });
      wroteSuccessfully = true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(`${root}: ${message}`);
    }
  }

  if (!wroteSuccessfully && errors.length > 0) {
    logger.warn(`Не удалось записать .devstack/runtime.json: ${errors.join('; ')}`);
  }
}

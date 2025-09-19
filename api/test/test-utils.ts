// Вспомогательные утилиты для E2E-тестов (Nest + Fastify)
import { INestApplication, CanActivate, ExecutionContext, ValidationPipe, VersioningType } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { FastifyAdapter } from '@nestjs/platform-fastify';


// Фейковая аутентификация: пускаем всех и подставляем user
class FakeAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    req.user = { userId: 'test-user', roles: ['employee'] };
    return true;
  }
}

// Фейковый Prisma, чтобы не подключаться к БД
class FakePrismaService {
  async onModuleInit() {}
  async onModuleDestroy() {}
  async enableShutdownHooks(_app: INestApplication) {}
}

export async function createTestApp(
  overrideProviders: Array<{ provide: any; useValue: any }> = [],
): Promise<INestApplication> {
  const { AppModule } = await import('../src/app.module');
  const { PrismaService } = await import('../src/db/prisma.service');
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(APP_GUARD)
    .useClass(FakeAuthGuard)
    .overrideProvider(PrismaService)
    .useClass(FakePrismaService as any);

  for (const p of overrideProviders) {
    builder = builder.overrideProvider(p.provide).useValue(p.useValue);
  }

  const moduleFixture: TestingModule = await builder.compile();

  const app = moduleFixture.createNestApplication();
  await app.init();
  return app;
}

export function httpInject(app: INestApplication) {
  // Fastify.inject для удобства
  const fastify = app.getHttpAdapter().getInstance();
  return fastify.inject.bind(fastify);
}

export async function createLightApp(params: {
  controllers: any[];
  providers?: Array<{ provide: any; useValue: any } | { provide: any; useClass: any } | any>;
}): Promise<INestApplication> {
  const baseProviders: any[] = [];
  const extra = params.providers ?? [];

  const builder = Test.createTestingModule({
    controllers: params.controllers,
    providers: [
      { provide: APP_GUARD, useClass: FakeAuthGuard },
      ...baseProviders,
      ...extra,
    ],
  });

  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication(new FastifyAdapter());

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

  await app.init();
  return app;
}

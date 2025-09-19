import 'reflect-metadata';

// Скрипт генерации OpenAPI JSON (для снапшотов/клиентов)
import fs from 'node:fs/promises';
import path from 'node:path';

import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { AppModule } from './app.module';

async function main() {
  // Лёгкий bootstrap без старта сервера
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: false }),
    { logger: false },
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('QyzmetAI API')
    .setDescription('REST API for QyzmetAI')
    .setVersion('1.0.0')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  const json = JSON.stringify(document, null, 2);

  const outPath = process.env.OPENAPI_OUTPUT;
  if (outPath) {
    const dir = path.dirname(outPath);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(outPath, json, 'utf8');
    // Сообщение в stdout для удобства CI
    // eslint-disable-next-line no-console
    console.log(`OpenAPI сохранён: ${outPath}`);
  } else {
    // Пишем в stdout, чтобы можно было делать редирект в файл
    process.stdout.write(json);
  }

  await app.close();
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Не удалось сгенерировать OpenAPI', err);
  process.exit(1);
});


import { Global, INestApplication, Injectable, Logger, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

import { AppConfigService } from '../config/config.module';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor(private readonly config: AppConfigService) {
    super({
      datasources: {
        db: {
          url: config.databaseUrl,
        },
      },
      log: [
        { emit: 'event', level: 'error' },
        { emit: 'event', level: 'warn' },
      ],
    });

    // ослабляем типы для стабильной компиляции тестов
    // @ts-ignore: тип событий Prisma $on конфликтует под ts-jest
    this.$on('error', (event: Prisma.LogEvent) => {
      this.logger.error(event.message, event.target);
    });

    // @ts-ignore: тип событий Prisma $on конфликтует под ts-jest
    this.$on('warn', (event: Prisma.LogEvent) => {
      this.logger.warn(event.message, event.target);
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    this.logger.log('Prisma connected to PostgreSQL');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    this.logger.log('Prisma connection closed');
  }

  async enableShutdownHooks(app: INestApplication): Promise<void> {
    app.enableShutdownHooks();

    // @ts-ignore: тип событий Prisma $on конфликтует под ts-jest
    this.$on('beforeExit', async () => {
      this.logger.log('Prisma shuts down, closing Nest');
      await app.close();
    });
  }
}

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}

import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import Redis from 'ioredis';

import { AppConfigService } from '../../config/config.module';

const MINUTE_LIMIT = 10;
const DAILY_LIMIT = 100;
const MINUTE_PREFIX = 'llm:quota:minute:';
const DAILY_PREFIX = 'llm:quota:day:';

export interface QuotaSnapshot {
  minuteCount: number;
  minuteLimit: number;
  minuteTtl: number;
  dailyCount: number;
  dailyLimit: number;
  dailyTtl: number;
}

@Injectable()
export class LlmQuotaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LlmQuotaService.name);
  private readonly redis: Redis;

  constructor(private readonly configService: AppConfigService) {
    this.redis = new Redis(this.configService.redisUrl, {
      lazyConnect: true,
      enableReadyCheck: true,
      maxRetriesPerRequest: 2,
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.redis.connect();
    } catch (error) {
      this.logger.error('Не удалось подключиться к Redis для квот', error);
      throw error;
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.redis.quit();
    } catch (error) {
      this.logger.warn('Ошибка при закрытии соединения Redis квот', error);
    }
  }

  // Получить текущее состояние квот без увеличения счётчиков
  async getSnapshot(userId: string): Promise<QuotaSnapshot> {
    const now = new Date();
    const minuteWindow = Math.floor(now.getTime() / 60000);
    const minuteKey = `${MINUTE_PREFIX}${userId}:${minuteWindow}`;
    const dayKey = `${DAILY_PREFIX}${userId}:${this.formatDay(now)}`;

    const res = await this.redis
      .multi()
      .get(minuteKey)
      .ttl(minuteKey)
      .get(dayKey)
      .ttl(dayKey)
      .exec();

    const minuteCount = Number(res?.[0]?.[1] ?? 0);
    const minuteTtl = this.normalizeTtl(res?.[1]?.[1], 60);
    const dailyCount = Number(res?.[2]?.[1] ?? 0);
    const dailyTtl = this.normalizeTtl(res?.[3]?.[1], this.secondsUntilEndOfDay(now));

    return {
      minuteCount,
      minuteLimit: MINUTE_LIMIT,
      minuteTtl,
      dailyCount,
      dailyLimit: DAILY_LIMIT,
      dailyTtl,
    };
  }

  async consume(userId: string): Promise<QuotaSnapshot> {
    if (!userId) {
      throw new ServiceUnavailableException('Недоступно значение пользователя для квот');
    }

    const now = new Date();
    const minuteWindow = Math.floor(now.getTime() / 60000);
    const minuteKey = `${MINUTE_PREFIX}${userId}:${minuteWindow}`;
    const dayKey = `${DAILY_PREFIX}${userId}:${this.formatDay(now)}`;

    let minuteCount = 0;
    let dailyCount = 0;

    try {
      const execResult = await this.redis
        .multi()
        .incr(minuteKey)
        .expire(minuteKey, 60, 'NX')
        .incr(dayKey)
        .expire(dayKey, this.secondsUntilEndOfDay(now), 'NX')
        .exec();

      if (!execResult) {
        throw new ServiceUnavailableException('Ошибка взаимодействия с Redis');
      }

      minuteCount = Number(execResult[0][1] ?? 0);
      dailyCount = Number(execResult[2][1] ?? 0);
    } catch (error) {
      this.logger.error('Сбой записи квот в Redis', error);
      throw new ServiceUnavailableException('Сервис квот временно недоступен');
    }

    const ttlResult = await this.redis
      .multi()
      .ttl(minuteKey)
      .ttl(dayKey)
      .exec();

    const minuteTtl = this.normalizeTtl(ttlResult?.[0]?.[1], 60);
    const dailyTtl = this.normalizeTtl(ttlResult?.[1]?.[1], this.secondsUntilEndOfDay(now));

    if (minuteCount > MINUTE_LIMIT) {
      throw new HttpException(
        {
          messageRu: 'Превышен минутный лимит запросов к модели',
          messageKk: 'Модельге минуттық лимит асырылды',
          errorCode: 'QUOTA_EXCEEDED',
          retryAfter: minuteTtl,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (dailyCount > DAILY_LIMIT) {
      throw new HttpException(
        {
          messageRu: 'Превышена дневная квота запросов',
          messageKk: 'Күндік квота асып кетті',
          errorCode: 'QUOTA_EXCEEDED',
          retryAfter: dailyTtl,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return {
      minuteCount,
      minuteLimit: MINUTE_LIMIT,
      minuteTtl,
      dailyCount,
      dailyLimit: DAILY_LIMIT,
      dailyTtl,
    };
  }

  private formatDay(date: Date): string {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private secondsUntilEndOfDay(date: Date): number {
    const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1));
    return Math.max(1, Math.floor((end.getTime() - date.getTime()) / 1000));
  }

  private normalizeTtl(raw: unknown, fallback: number): number {
    if (typeof raw === 'number' && raw > 0) {
      return raw;
    }
    return fallback;
  }
}

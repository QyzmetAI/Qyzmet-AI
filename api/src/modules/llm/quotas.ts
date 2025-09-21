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
  private redisReady = false;
  private fallbackNotified = false;
  private reconnectTimer?: NodeJS.Timeout;
  private reconnectDelayMs = 5_000;
  private lastErrorLogAt = 0;
  private connectionClosedLogged = false;
  private reconnectEnabled = true;
  private hadSuccessfulConnection = false;

  constructor(private readonly configService: AppConfigService) {
    this.redis = new Redis(this.configService.redisUrl, {
      lazyConnect: true,
      enableReadyCheck: true,
      maxRetriesPerRequest: null,
    });

    this.redis.on('ready', () => {
      this.redisReady = true;
      this.fallbackNotified = false;
      this.clearReconnectTimer();
      this.reconnectDelayMs = 5_000;
      this.lastErrorLogAt = 0;
      this.connectionClosedLogged = false;
      this.reconnectEnabled = true;
      this.hadSuccessfulConnection = true;
      this.logger.log('Redis connection ready for LLM quotas');
    });

    this.redis.on('end', () => {
      this.redisReady = false;
      if (this.connectionClosedLogged) {
        this.logger.debug('Redis connection closed for LLM quotas');
      } else {
        this.logger.warn('Redis connection closed for LLM quotas');
        this.connectionClosedLogged = true;
      }
      this.handleFallback('Redis соединение потеряно, квоты временно отключены.');
    });

    this.redis.on('error', (error) => {
      this.logRedisError(error, 'Redis error in LlmQuotaService');
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.redis.connect();
    } catch (error) {
      this.redisReady = false;
      await this.safelyDisconnect();
      this.handleFallback('Не удалось подключиться к Redis для квот, квоты будут пропущены.', { disableReconnect: true });
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      this.clearReconnectTimer();
      await this.redis.quit();
    } catch (error) {
      if (!this.isConnectionClosedError(error)) {
        this.logger.warn('Ошибка при закрытии соединения Redis квот', error);
      }
    }
  }

  // Получить текущее состояние квот без увеличения счётчиков
  async getSnapshot(userId: string): Promise<QuotaSnapshot> {
    const now = new Date();
    const minuteWindow = Math.floor(now.getTime() / 60000);
    const minuteKey = `${MINUTE_PREFIX}${userId}:${minuteWindow}`;
    const dayKey = `${DAILY_PREFIX}${userId}:${this.formatDay(now)}`;

    if (!this.redisReady) {
      this.handleFallback('Redis недоступен, возвращаем квоты по умолчанию.', { disableReconnect: !this.hadSuccessfulConnection });
      return this.defaultSnapshot();
    }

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

    if (!this.redisReady) {
      this.handleFallback('Redis недоступен, квоты LLM временно не применяются.', { disableReconnect: !this.hadSuccessfulConnection });
      return this.defaultSnapshot();
    }

    try {
      const execResult = await this.redis
        .multi()
        .incr(minuteKey)
        .expire(minuteKey, 60, 'NX')
        .incr(dayKey)
        .expire(dayKey, this.secondsUntilEndOfDay(now), 'NX')
        .exec();

      if (!execResult) {
        // Fallback to default snapshot without blocking user flow
        this.handleFallback('Ошибка взаимодействия с Redis при учёте квот');
        return this.defaultSnapshot();
      }

      minuteCount = Number(execResult[0][1] ?? 0);
      dailyCount = Number(execResult[2][1] ?? 0);
    } catch (error) {
      this.logRedisError(error, 'Сбой записи квот в Redis');
      this.handleFallback('Квоты временно отключены из-за ошибки Redis');
      return this.defaultSnapshot();
    }

    let minuteTtl = 60;
    let dailyTtl = this.secondsUntilEndOfDay(now);
    try {
      const ttlResult = await this.redis
        .multi()
        .ttl(minuteKey)
        .ttl(dayKey)
        .exec();
      minuteTtl = this.normalizeTtl(ttlResult?.[0]?.[1], 60);
      dailyTtl = this.normalizeTtl(ttlResult?.[1]?.[1], this.secondsUntilEndOfDay(now));
    } catch (error) {
      this.logRedisError(error, 'Сбой чтения TTL квот в Redis');
      this.handleFallback('Не удалось прочитать TTL квот, используются значения по умолчанию');
    }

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

  private defaultSnapshot(): QuotaSnapshot {
    return {
      minuteCount: 0,
      minuteLimit: MINUTE_LIMIT,
      minuteTtl: 60,
      dailyCount: 0,
      dailyLimit: DAILY_LIMIT,
      dailyTtl: this.secondsUntilEndOfDay(new Date()),
    };
  }

  private notifyFallback(message: string): void {
    if (this.fallbackNotified) {
      return;
    }

    this.logger.warn(message);
    this.fallbackNotified = true;
  }

  private async safelyDisconnect(): Promise<void> {
    try {
      await this.redis.disconnect();
    } catch {
      // ignore disconnect errors
    }
  }

  private scheduleReconnect(): void {
    if (!this.reconnectEnabled || this.redisReady || this.reconnectTimer) {
      return;
    }

    const delay = this.reconnectDelayMs;
    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = undefined;
      try {
        await this.redis.connect();
      } catch (error) {
        this.logRedisError(error, 'Redis reconnect failed in LlmQuotaService');
        await this.safelyDisconnect();
        this.reconnectDelayMs = Math.min(this.reconnectDelayMs * 2, 60_000);
        this.scheduleReconnect();
        return;
      }

      this.reconnectDelayMs = 5_000;
    }, delay);

    this.reconnectTimer.unref?.();
  }

  private clearReconnectTimer(): void {
    if (!this.reconnectTimer) {
      return;
    }

    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
  }

  private logRedisError(error: unknown, context: string): void {
    const details = error instanceof Error ? error.stack ?? error.message : String(error);
    if (this.redisReady) {
      this.logger.error(context, details);
      return;
    }

    const now = Date.now();
    if (now - this.lastErrorLogAt > 30_000) {
      this.lastErrorLogAt = now;
      this.logger.warn(`${context}: ${details}`);
    } else {
      this.logger.debug(`${context}: ${details}`);
    }
  }

  private handleFallback(message: string, options?: { disableReconnect?: boolean }): void {
    if (message) {
      this.notifyFallback(message);
    }

    if (options?.disableReconnect || !this.hadSuccessfulConnection) {
      this.reconnectEnabled = false;
      this.clearReconnectTimer();
      return;
    }

    this.reconnectEnabled = true;
    this.scheduleReconnect();
  }

  private isConnectionClosedError(error: unknown): boolean {
    return error instanceof Error && error.message?.toLowerCase().includes('connection is closed');
  }
}

// Короткие RU‑комментарии: rate limit для IM (сообщения)
import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import Redis from 'ioredis';

import { AppConfigService } from '../../config/config.module';

const MINUTE_LIMIT = 60; // сообщений в минуту на пользователя
const KEY_PREFIX = 'im:rate:minute:';

interface AuthenticatedRequest extends FastifyRequest {
  user?: { userId: string };
}

@Injectable()
export class ImRateLimitGuard implements CanActivate, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ImRateLimitGuard.name);
  private readonly redis: Redis;
  private redisReady = false;
  private fallbackNotified = false;
  private reconnectTimer?: NodeJS.Timeout;
  private reconnectDelayMs = 5_000;
  private lastErrorLogAt = 0;
  private connectionClosedLogged = false;
  private reconnectEnabled = true;
  private hadSuccessfulConnection = false;

  constructor(private readonly config: AppConfigService) {
    this.redis = new Redis(this.config.redisUrl, {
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
      this.logger.log('Redis connection ready for IM rate limits');
    });

    this.redis.on('end', () => {
      this.redisReady = false;
      if (this.connectionClosedLogged) {
        this.logger.debug('Redis connection closed for IM rate limits');
      } else {
        this.logger.warn('Redis connection closed for IM rate limits');
        this.connectionClosedLogged = true;
      }
      this.handleFallback('Redis недоступен, лимитирование IM будет отключено до восстановления.');
    });

    this.redis.on('error', (error) => {
      this.logRedisError(error, 'Redis error in ImRateLimitGuard');
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.redis.connect();
    } catch (e) {
      this.redisReady = false;
      await this.safelyDisconnect();
      this.handleFallback('Не удалось подключиться к Redis для лимитов IM, лимитирование отключено.', { disableReconnect: true });
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      this.clearReconnectTimer();
      await this.redis.quit();
    } catch (e) {
      if (!this.isConnectionClosedError(e)) {
        this.logger.warn('Ошибка при закрытии соединения Redis (IM limits)', e as any);
      }
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const req = http.getRequest<AuthenticatedRequest>();
    const userId = req.user?.userId;
    if (!userId) return true; // на этапе аутентификации отсекается

    if (!this.redisReady) {
      this.handleFallback('Redis недоступен, лимиты IM временно не применяются.', { disableReconnect: !this.hadSuccessfulConnection });
      return true;
    }

    const now = Date.now();
    const minuteWindow = Math.floor(now / 60000);
    const key = `${KEY_PREFIX}${userId}:${minuteWindow}`;

    let count = 0;
    try {
      const exec = await this.redis
        .multi()
        .incr(key)
        .expire(key, 60, 'NX')
        .ttl(key)
        .exec();
      if (!exec) {
        throw new Error('redis_exec_failed');
      }
      count = Number(exec[0][1] ?? 0);
      const ttl = Number(exec[2][1] ?? 60);

      if (count > MINUTE_LIMIT) {
        throw new HttpException(
          { messageRu: 'Превышен лимит отправки сообщений', messageKk: 'Хабарлама жіберу лимиті асты', errorCode: 'IM_RATE_LIMIT', retryAfter: ttl },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    } catch (err) {
      if (err instanceof HttpException) throw err;
      this.logger.error('Сбой проверки лимита IM', err as any);
      // В случае сбоя — не блокируем пользователя
    }

    return true;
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
        this.logRedisError(error, 'Redis reconnect failed in ImRateLimitGuard');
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

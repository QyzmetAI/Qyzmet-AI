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

  constructor(private readonly config: AppConfigService) {
    this.redis = new Redis(this.config.redisUrl, {
      lazyConnect: true,
      enableReadyCheck: true,
      maxRetriesPerRequest: 2,
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.redis.connect();
    } catch (e) {
      this.logger.error('Не удалось подключиться к Redis для лимитов IM', e as any);
      throw e;
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.redis.quit();
    } catch (e) {
      this.logger.warn('Ошибка при закрытии соединения Redis (IM limits)', e as any);
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const req = http.getRequest<AuthenticatedRequest>();
    const userId = req.user?.userId;
    if (!userId) return true; // на этапе аутентификации отсекается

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
}


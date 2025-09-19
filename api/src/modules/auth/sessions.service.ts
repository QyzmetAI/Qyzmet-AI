import { Injectable, Logger, OnModuleDestroy, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Session, User, UserRole } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import Redis from 'ioredis';

import type { AppConfigService } from '../../config/config.module';
import type { UsersService } from '../users/users.service';

const ACCESS_REVOKED_PREFIX = 'auth:revoked:access:';
const REFRESH_REVOKED_PREFIX = 'auth:revoked:refresh:';
const SESSION_REVOKED_PREFIX = 'auth:revoked:session:';

export interface SessionMetadata {
  userAgent?: string | null;
  ip?: string | null;
}

export interface IssueTokensResult {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresIn: number;
  sessionId: string;
}

export interface SessionItemDto {
  id: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: Date;
  lastUsedAt: Date;
}

export interface BaseJwtPayload {
  sub: string;
  sid: string;
  jti: string;
  iat: number;
  exp: number;
  type: 'access' | 'refresh';
}

export interface AccessJwtPayload extends BaseJwtPayload {
  type: 'access';
  role: UserRole;
}

export interface RefreshJwtPayload extends BaseJwtPayload {
  type: 'refresh';
}

@Injectable()
export class SessionsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SessionsService.name);
  private readonly redis: Redis;

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: AppConfigService,
  ) {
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
      this.logger.error('Не удалось подключиться к Redis для сессий');
      throw error;
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.redis.quit();
    } catch (error) {
      this.logger.warn('Ошибка при закрытии подключения Redis', error instanceof Error ? error.message : 'unknown');
    }
  }

  async issueNewSession(user: User, metadata: SessionMetadata): Promise<IssueTokensResult> {
    const sessionId = randomUUID();
    const refreshToken = await this.createRefreshToken(user.id, sessionId);

    await this.usersService.createSession({
      id: sessionId,
      userId: user.id,
      refreshTokenHash: this.hashToken(refreshToken),
      ...this.normalizeMetadata(metadata),
    });

    const accessToken = await this.createAccessToken(user, sessionId);

    return {
      accessToken,
      refreshToken,
      accessTokenExpiresIn: this.configService.jwtAccessTtlSeconds,
      sessionId,
    };
  }

  async rotateSession(
    user: User,
    session: Session,
    refreshToken: string,
    payload: RefreshJwtPayload,
    metadata: SessionMetadata,
  ): Promise<IssueTokensResult> {
    await this.ensureSessionActive(session.id);

    const providedHash = this.hashToken(refreshToken);

    if (providedHash !== session.refreshTokenHash) {
      await this.markRefreshTokenRevoked(payload.jti, payload.exp);
      throw new UnauthorizedException('Токен обновления не совпадает');
    }

    const nextRefreshToken = await this.createRefreshToken(user.id, session.id);

    await this.usersService.updateSession(session.id, {
      refreshTokenHash: this.hashToken(nextRefreshToken),
      lastUsedAt: new Date(),
      ...this.normalizeMetadata(metadata),
    });

    await this.markRefreshTokenRevoked(payload.jti, payload.exp);

    const nextAccessToken = await this.createAccessToken(user, session.id);

    return {
      accessToken: nextAccessToken,
      refreshToken: nextRefreshToken,
      accessTokenExpiresIn: this.configService.jwtAccessTtlSeconds,
      sessionId: session.id,
    };
  }

  async listSessions(userId: string): Promise<SessionItemDto[]> {
    const sessions = await this.usersService.getActiveSessionsByUser(userId);

    return sessions.map((session) => ({
      id: session.id,
      userAgent: session.userAgent ?? null,
      ip: session.ip ?? null,
      createdAt: session.createdAt,
      lastUsedAt: session.lastUsedAt,
    }));
  }

  async revokeSession(userId: string, sessionId: string): Promise<void> {
    const session = await this.usersService.getSessionById(sessionId);

    if (!session || session.userId !== userId) {
      throw new UnauthorizedException('Сессия не принадлежит пользователю');
    }

    await this.usersService.revokeSession(sessionId);
    await this.markSessionRevoked(sessionId);
  }

  async revokeAllSessions(userId: string): Promise<void> {
    const sessions = await this.usersService.getActiveSessionsByUser(userId);

    if (sessions.length === 0) {
      return;
    }

    await this.usersService.revokeAllSessions(userId);

    await Promise.all(sessions.map((session) => this.markSessionRevoked(session.id)));
  }

  async markAccessTokenRevoked(jti: string, exp: number): Promise<void> {
    if (!jti) {
      return;
    }

    await this.setRevocation(ACCESS_REVOKED_PREFIX + jti, exp);
  }

  async markRefreshTokenRevoked(jti: string, exp: number): Promise<void> {
    if (!jti) {
      return;
    }

    await this.setRevocation(REFRESH_REVOKED_PREFIX + jti, exp);
  }

  async isAccessTokenRevoked(jti: string): Promise<boolean> {
    if (!jti) {
      return true;
    }

    return (await this.redis.exists(ACCESS_REVOKED_PREFIX + jti)) === 1;
  }

  async isRefreshTokenRevoked(jti: string): Promise<boolean> {
    if (!jti) {
      return true;
    }

    return (await this.redis.exists(REFRESH_REVOKED_PREFIX + jti)) === 1;
  }

  async isSessionRevoked(sessionId: string): Promise<boolean> {
    if (!sessionId) {
      return true;
    }

    return (await this.redis.exists(SESSION_REVOKED_PREFIX + sessionId)) === 1;
  }

  async ensureSessionActive(sessionId: string): Promise<void> {
    if (!sessionId) {
      throw new UnauthorizedException('Сессия недоступна');
    }

    const isRevoked = await this.isSessionRevoked(sessionId);

    if (isRevoked) {
      throw new UnauthorizedException('Сессия отозвана');
    }

    const session = await this.usersService.getSessionById(sessionId);

    if (!session) {
      await this.markSessionRevoked(sessionId);
      throw new UnauthorizedException('Сессия не найдена');
    }
  }

  async validateRefreshToken(
    payload: RefreshJwtPayload,
    token: string,
  ): Promise<{ user: User; session: Session }> {
    if (payload.type !== 'refresh') {
      throw new UnauthorizedException('Неверный тип токена');
    }

    if (await this.isRefreshTokenRevoked(payload.jti)) {
      throw new UnauthorizedException('Токен уже отозван');
    }

    const session = await this.usersService.getSessionById(payload.sid);

    if (!session) {
      throw new UnauthorizedException('Сессия не найдена');
    }

    const user = await this.usersService.getUserById(session.userId);

    if (!user) {
      throw new UnauthorizedException('Пользователь не найден');
    }

    const providedHash = this.hashToken(token);

    if (providedHash !== session.refreshTokenHash) {
      await this.usersService.revokeSession(session.id);
      await this.markSessionRevoked(session.id);
      throw new UnauthorizedException('Токен обновления устарел');
    }

    return { user, session };
  }

  private async createAccessToken(user: User, sessionId: string): Promise<string> {
    const payload: AccessJwtPayload = {
      sub: user.id,
      sid: sessionId,
      role: user.role,
      jti: randomUUID(),
      type: 'access',
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + this.configService.jwtAccessTtlSeconds,
    };

    return this.jwtService.signAsync(payload, {
      secret: this.configService.jwtAccessSecret,
      expiresIn: this.configService.jwtAccessTtlSeconds,
    });
  }

  private async createRefreshToken(userId: string, sessionId: string): Promise<string> {
    const payload: RefreshJwtPayload = {
      sub: userId,
      sid: sessionId,
      jti: randomUUID(),
      type: 'refresh',
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + this.configService.jwtRefreshTtlSeconds,
    };

    return this.jwtService.signAsync(payload, {
      secret: this.configService.jwtRefreshSecret,
      expiresIn: this.configService.jwtRefreshTtlSeconds,
    });
  }

  private async markSessionRevoked(sessionId: string): Promise<void> {
    await this.redis.set(SESSION_REVOKED_PREFIX + sessionId, '1', 'EX', this.configService.jwtRefreshTtlSeconds);
  }

  private async setRevocation(key: string, exp: number): Promise<void> {
    const now = Math.floor(Date.now() / 1000);
    const ttl = Math.max(1, exp - now);

    await this.redis.set(key, '1', 'EX', ttl);
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private normalizeMetadata(metadata: SessionMetadata): SessionMetadata {
    const cleaned: SessionMetadata = {};

    if (metadata.userAgent !== undefined) {
      cleaned.userAgent = metadata.userAgent ? metadata.userAgent.slice(0, 512) : null;
    }

    if (metadata.ip !== undefined) {
      cleaned.ip = metadata.ip ?? null;
    }

    return cleaned;
  }
}

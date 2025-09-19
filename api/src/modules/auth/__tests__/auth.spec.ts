// Кратко: юнит-тесты блокировок/ротации в Auth
import { UnauthorizedException, HttpException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { AuthService } from '../auth.service';
import { SessionsService } from '../sessions.service';

// Моки UsersService (минимум методов)
class UsersServiceMock {
  private users: Record<string, any> = {};
  private sessions: Record<string, any> = {};

  setUser(user: any) {
    this.users[user.username] = user;
  }

  async getUserByUsername(username: string) {
    return this.users[username] ?? null;
  }

  async updateUser(id: string, patch: any) {
    const user = Object.values(this.users).find((u: any) => u.id === id);
    if (user) Object.assign(user, patch);
  }

  async createSession(session: any) {
    this.sessions[session.id] = session;
  }

  async updateSession(id: string, patch: any) {
    Object.assign(this.sessions[id], patch);
  }

  async revokeSession(id: string) {
    if (this.sessions[id]) this.sessions[id].revoked = true;
  }

  async revokeAllSessions(userId: string) {
    for (const s of Object.values(this.sessions)) {
      if ((s as any).userId === userId) (s as any).revoked = true;
    }
  }

  async getSessionById(id: string) {
    return this.sessions[id] ?? null;
  }

  async getActiveSessionsByUser(userId: string) {
    return Object.values(this.sessions).filter((s: any) => s.userId === userId && !s.revoked);
  }

  async getUserById(id: string) {
    return Object.values(this.users).find((u: any) => u.id === id) ?? null;
  }
}

// Фейковый Redis для SessionsService
class RedisMock {
  private store = new Map<string, any>();
  async connect() {}
  async quit() {}
  async set(key: string, value: string, mode?: string, ttl?: number) {
    this.store.set(key, { value, ttl: ttl ?? 0, setAt: Math.floor(Date.now() / 1000) });
  }
  async exists(key: string) {
    return this.store.has(key) ? 1 : 0;
  }
}

describe('Auth: блокировки/ротация', () => {
  const NOW = new Date('2024-11-01T10:00:00Z');

  beforeAll(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  test('Rate limit: TooManyRequests после повторных попыток', async () => {
    const users = new UsersServiceMock();
    const auth = new AuthService(users as any);

    // 5 допустимых попыток в окне, 6-я — 429 (валидируем по IP)
    for (let i = 0; i < 5; i++) {
      await expect(auth.validateLocalUser('foo', 'x', { ip: '1.2.3.4' })).rejects.toBeInstanceOf(UnauthorizedException);
    }
    try {
      await auth.validateLocalUser('foo', 'x', { ip: '1.2.3.4' });
      throw new Error('expected 429');
    } catch (e: any) {
      expect(e).toBeInstanceOf(HttpException);
      expect(typeof e.getStatus === 'function' ? e.getStatus() : e.status).toBe(429);
    }
  });

  test('Lockout: после 10 неверных попыток — блокировка', async () => {
    const users = new UsersServiceMock();
    // Пользователь с неправильным паролем (hash другого пароля)
    const auth = new AuthService(users as any);

    // Подготовим пользователя с валидным хешем пароля "Correct1!Pass"
    const correctPassword = 'Correct1!Pass';
    const wrongPassword = 'Wrong1!Pass';
    const hash = await auth.hashPassword(correctPassword);
    users.setUser({ id: 'u1', username: 'ivan', passwordHash: hash, lockedUntil: null });

    // 10 неверных попыток (обход rate-limit: разный IP)
    for (let i = 0; i < 10; i++) {
      await expect(auth.validateLocalUser('ivan', wrongPassword, { ip: `10.0.0.${i}` })).rejects.toBeInstanceOf(UnauthorizedException);
    }

    // Теперь пользователь должен быть заблокирован (lockedUntil > now)
    try {
      await auth.validateLocalUser('ivan', correctPassword);
      throw new Error('expected 423');
    } catch (e: any) {
      expect(e).toBeInstanceOf(HttpException);
      expect(typeof e.getStatus === 'function' ? e.getStatus() : e.status).toBe(423);
    }
  });

  test('Rotation/Revocation: validateRefreshToken и rotateSession', async () => {
    const users = new UsersServiceMock();
    const jwt = {
      // Возвращаем фиктивные токены, не трогая jsonwebtoken
      signAsync: async (payload: any) => `token-${payload.type}-${payload.sid ?? 'na'}`,
    } as unknown as JwtService;
    const config = {
      redisUrl: 'redis://localhost:6379',
      jwtAccessTtlSeconds: 3600,
      jwtRefreshTtlSeconds: 86400,
      jwtAccessSecret: 'a',
      jwtRefreshSecret: 'b',
    } as any;

    const sessions = new SessionsService(users as any, jwt, config);
    // Подменяем Redis
    (sessions as any).redis = new RedisMock();

    const user = { id: 'u1', role: 'employee' } as any;
    users.setUser({ id: 'u1', username: 'ivan', passwordHash: 'n/a', lockedUntil: null });

    // Создаём сессию вручную
    await users.createSession({ id: 's1', userId: user.id, refreshTokenHash: 'x', userAgent: null, ip: null, createdAt: NOW, lastUsedAt: NOW });

    // Сохраним хеш от произвольного рефреш-токена (без генерации JWT)
    const issued = 'refresh-token-1';
    const crypto = await import('node:crypto');
    const issuedHash = crypto.createHash('sha256').update(issued).digest('hex');
    await users.updateSession('s1', { refreshTokenHash: issuedHash });

    // validateRefreshToken должен вернуть user/session
    const payload: any = { sub: user.id, sid: 's1', jti: 'jt1', type: 'refresh', iat: Math.floor(Date.now()/1000), exp: Math.floor(Date.now()/1000) + 1000 };
    const validated = await sessions.validateRefreshToken(payload, issued);
    expect(validated.user.id).toBe('u1');
    expect(validated.session.id).toBe('s1');

    // rotateSession выдаёт новую пару токенов и обновляет lastUsedAt + hash
    const rotated = await sessions.rotateSession(user as any, validated.session as any, issued, payload, { ip: '1.1.1.1', userAgent: 'UA' });
    expect(rotated.accessToken).toBeTruthy();
    expect(rotated.refreshToken).toBeTruthy();

    const sessionAfter = await users.getSessionById('s1');
    expect(sessionAfter.lastUsedAt instanceof Date).toBe(true);
    expect(sessionAfter.refreshTokenHash).not.toBe((sessions as any).hashToken(issued));

    // Неверный хеш -> revokeSession и ошибка
    await expect(
      sessions.validateRefreshToken(payload, 'other-token'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
// Мокаем password.policy, чтобы обойти синтаксис Unicode RegExp
jest.mock('../password.policy', () => ({
  assertPasswordPolicy: () => void 0,
  validatePasswordPolicy: () => ({ valid: true, errors: [] }),
  PASSWORD_MIN_LENGTH: 12,
}));

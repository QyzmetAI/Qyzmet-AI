import { Injectable, Logger, UnauthorizedException, HttpException, HttpStatus } from '@nestjs/common';
import { LanguageCode, User, UserRole } from '@prisma/client';
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

import { UsersService, UpdateUserInput } from '../users/users.service';
import { AppConfigService } from '../../config/config.module';
import { assertPasswordPolicy } from './password.policy';

const scrypt = promisify(scryptCallback);

const MAX_FAILED_ATTEMPTS = 10;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const HASH_PREFIX = 'scrypt';

interface FailedAttemptState {
  count: number;
  lastAttemptAt: number;
}

interface RateLimitState {
  count: number;
  resetAt: number;
}

export interface LoginContext {
  ip?: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly failedAttempts = new Map<string, FailedAttemptState>();
  private readonly rateLimits = new Map<string, RateLimitState>();

  constructor(
    private readonly usersService: UsersService,
    private readonly configService: AppConfigService,
  ) {}

  async hashPassword(password: string): Promise<string> {
    assertPasswordPolicy(password);

    const salt = randomBytes(16);
    const derivedKey = (await scrypt(password, salt, 64)) as Buffer;

    return `${HASH_PREFIX}:${salt.toString('hex')}:${derivedKey.toString('hex')}`;
  }

  async validateLocalUser(username: string, password: string, context: LoginContext = {}): Promise<User> {
    const normalizedUsername = username.trim();

    if (!normalizedUsername) {
      throw new UnauthorizedException('Неверные учетные данные');
    }

    this.enforceRateLimit(context.ip ?? 'unknown');

    let user = await this.usersService.getUserByUsername(normalizedUsername);
    const now = Date.now();

    if (user?.lockedUntil && user.lockedUntil.getTime() > now) {
      const retryAfter = Math.ceil((user.lockedUntil.getTime() - now) / 1000);
      // 423 (Locked) может отсутствовать в типах HttpStatus — используем число напрямую
      throw new HttpException({ message: 'Учетная запись временно заблокирована', retry_after: retryAfter }, 423);
    }

    if ((!user || !user.passwordHash) && (await this.tryEnsureDevAdmin(normalizedUsername, password, user ?? null))) {
      user = await this.usersService.getUserByUsername(normalizedUsername);
    }

    if (!user || !user.passwordHash) {
      await this.registerFailure(normalizedUsername, user ?? null);
      throw new UnauthorizedException('Неверные учетные данные');
    }

    let passwordValid = await this.verifyPassword(user.passwordHash, password);

    if (!passwordValid) {
      const devSynced = await this.tryEnsureDevAdmin(normalizedUsername, password, user);
      if (devSynced) {
        user = await this.usersService.getUserByUsername(normalizedUsername);
        passwordValid = user?.passwordHash ? await this.verifyPassword(user.passwordHash, password) : false;
      }
    }

    if (!passwordValid || !user) {
      await this.registerFailure(normalizedUsername, user ?? null);
      throw new UnauthorizedException('Неверные учетные данные');
    }

    await this.resetFailures(normalizedUsername, user);

    return user;
  }

  private get isProduction(): boolean {
    return process.env.NODE_ENV === 'production';
  }

  private async tryEnsureDevAdmin(username: string, password: string, existing: User | null): Promise<User | null> {
    if (this.isProduction) {
      return null;
    }

    const dev = this.configService.devAdmin;
    if (username !== dev.username.trim() || password !== dev.password) {
      return null;
    }

    const passwordHash = await this.hashPassword(dev.password);

    if (!existing) {
      return this.usersService.createUser({
        username: username.trim(),
        passwordHash,
        fullName: dev.fullName,
        iin: dev.iin,
        email: dev.email,
        role: UserRole.ADMIN,
        langPref: LanguageCode.RU,
      });
    }

    const updates: UpdateUserInput = {
      passwordHash,
      role: UserRole.ADMIN,
      lockedUntil: null,
    };

    if (dev.fullName && existing.fullName !== dev.fullName) {
      updates.fullName = dev.fullName;
    }

    if (dev.email && existing.email !== dev.email.toLowerCase()) {
      updates.email = dev.email;
    }

    if (existing.langPref !== LanguageCode.RU) {
      updates.langPref = LanguageCode.RU;
    }

    await this.usersService.updateUser(existing.id, updates);
    return this.usersService.getUserById(existing.id);
  }

  private enforceRateLimit(key: string): void {
    const now = Date.now();
    const existing = this.rateLimits.get(key);

    if (existing && existing.resetAt <= now) {
      this.rateLimits.delete(key);
    }

    const current = this.rateLimits.get(key) ?? { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };

    if (current.resetAt <= now) {
      current.count = 0;
      current.resetAt = now + RATE_LIMIT_WINDOW_MS;
    }

    if (current.count >= RATE_LIMIT_MAX_ATTEMPTS) {
      const retryAfter = Math.ceil((current.resetAt - now) / 1000);
      throw new HttpException({ message: 'Слишком много попыток, повторите позже', retry_after: retryAfter }, HttpStatus.TOO_MANY_REQUESTS);
    }

    current.count += 1;
    this.rateLimits.set(key, current);
  }

  private async registerFailure(username: string, user: User | null): Promise<void> {
    const now = Date.now();
    const state = this.failedAttempts.get(username) ?? { count: 0, lastAttemptAt: now };

    state.count += 1;
    state.lastAttemptAt = now;
    this.failedAttempts.set(username, state);

    if (state.count >= MAX_FAILED_ATTEMPTS) {
      const lockedUntil = new Date(now + LOCKOUT_DURATION_MS);

      if (user) {
        await this.usersService.updateUser(user.id, { lockedUntil });
      }

      this.failedAttempts.delete(username);
      this.logger.warn('Пользователь заблокирован после множества неудачных попыток');
    }
  }

  private async resetFailures(username: string, user: User): Promise<void> {
    if (this.failedAttempts.has(username)) {
      this.failedAttempts.delete(username);
    }

    if (user.lockedUntil) {
      await this.usersService.updateUser(user.id, { lockedUntil: null });
    }
  }

  private async verifyPassword(hash: string, password: string): Promise<boolean> {
    const parts = hash.split(':');

    if (parts.length !== 3 || parts[0] !== HASH_PREFIX) {
      this.logger.error('Неизвестный формат хеша пароля');
      return false;
    }

    const [, saltHex, keyHex] = parts;
    const salt = Buffer.from(saltHex, 'hex');
    const storedKey = Buffer.from(keyHex, 'hex');

    const derivedKey = (await scrypt(password, salt, storedKey.length)) as Buffer;

    return timingSafeEqual(storedKey, derivedKey);
  }
}

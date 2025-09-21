import { BadRequestException, Injectable } from '@nestjs/common';
import { Department, LanguageCode, Prisma, Session, User, UserRole } from '@prisma/client';

import { UsersRepository } from './users.repository';

export interface CreateUserInput {
  id?: string;
  username: string;
  passwordHash?: string | null;
  fullName: string;
  iin: string;
  email?: string | null;
  phone?: string | null;
  role?: UserRole;
  langPref?: LanguageCode;
  departmentId?: string | null;
  lockedUntil?: Date | null;
}

export interface UpdateUserInput {
  fullName?: string;
  email?: string | null;
  phone?: string | null;
  role?: UserRole;
  langPref?: LanguageCode;
  departmentId?: string | null;
  lockedUntil?: Date | null;
  passwordHash?: string | null;
}

export interface CreateSessionInput {
  id?: string;
  userId: string;
  refreshTokenHash: string;
  userAgent?: string | null;
  ip?: string | null;
  lastUsedAt?: Date;
}

export interface UpdateSessionInput {
  refreshTokenHash?: string;
  userAgent?: string | null;
  ip?: string | null;
  lastUsedAt?: Date;
}

@Injectable()
export class UsersService {
  constructor(private readonly usersRepository: UsersRepository) {}

  async createUser(payload: CreateUserInput): Promise<User> {
    const normalizedUsername = payload.username.trim();
    const normalizedIin = this.normalizeIin(payload.iin);

    const data: Prisma.UserUncheckedCreateInput = {
      id: payload.id,
      username: normalizedUsername,
      passwordHash: payload.passwordHash ?? null,
      fullName: payload.fullName.trim(),
      iin: normalizedIin,
      email: payload.email?.trim().toLowerCase() ?? null,
      phone: payload.phone?.trim() ?? null,
      role: payload.role ?? UserRole.EMPLOYEE,
      langPref: payload.langPref ?? LanguageCode.RU,
      departmentId: payload.departmentId ?? null,
      lockedUntil: payload.lockedUntil ?? null,
    };

    return this.usersRepository.createUser(data);
  }

  async updateUser(id: string, payload: UpdateUserInput): Promise<User> {
    const data: Prisma.UserUncheckedUpdateInput = {};

    if (payload.fullName !== undefined) {
      data.fullName = payload.fullName.trim();
    }

    if (payload.email !== undefined) {
      data.email = payload.email ? payload.email.trim().toLowerCase() : null;
    }

    if (payload.phone !== undefined) {
      data.phone = payload.phone ? payload.phone.trim() : null;
    }

    if (payload.role !== undefined) {
      data.role = payload.role;
    }

    if (payload.langPref !== undefined) {
      data.langPref = payload.langPref;
    }

    if (payload.departmentId !== undefined) {
      data.departmentId = payload.departmentId;
    }

    if (payload.lockedUntil !== undefined) {
      data.lockedUntil = payload.lockedUntil;
    }

    if (payload.passwordHash !== undefined) {
      data.passwordHash = payload.passwordHash;
    }

    return this.usersRepository.updateUser(id, data);
  }

  async getUserById(id: string): Promise<User | null> {
    return this.usersRepository.findUserById(id);
  }

  async getUserByUsername(username: string): Promise<User | null> {
    return this.usersRepository.findUserByUsername(username.trim());
  }

  async getUserByIin(iin: string): Promise<User | null> {
    return this.usersRepository.findUserByIin(this.normalizeIin(iin));
  }

  async listUsersByDepartment(departmentId: string | null): Promise<User[]> {
    return this.usersRepository.listUsersByDepartment(departmentId);
  }

  async createSession(payload: CreateSessionInput): Promise<Session> {
    return this.usersRepository.createSession({
      id: payload.id,
      userId: payload.userId,
      refreshTokenHash: payload.refreshTokenHash.trim(),
      userAgent: payload.userAgent ? payload.userAgent.slice(0, 512) : null,
      ip: payload.ip?.trim() ?? null,
      lastUsedAt: payload.lastUsedAt ?? new Date(),
    });
  }

  async updateSession(id: string, payload: UpdateSessionInput): Promise<Session> {
    const data: Prisma.SessionUpdateInput = {};

    if (payload.refreshTokenHash !== undefined) {
      data.refreshTokenHash = payload.refreshTokenHash.trim();
    }

    if (payload.userAgent !== undefined) {
      data.userAgent = payload.userAgent ? payload.userAgent.slice(0, 512) : null;
    }

    if (payload.ip !== undefined) {
      data.ip = payload.ip ? payload.ip.trim() : null;
    }

    if (payload.lastUsedAt !== undefined) {
      data.lastUsedAt = payload.lastUsedAt;
    }

    return this.usersRepository.updateSession(id, data);
  }

  async touchSession(sessionId: string): Promise<Session> {
    return this.usersRepository.updateSession(sessionId, {
      lastUsedAt: new Date(),
    });
  }

  async getSessionById(sessionId: string): Promise<Session | null> {
    return this.usersRepository.findSessionById(sessionId);
  }

  async getActiveSessionsByUser(userId: string): Promise<Session[]> {
    return this.usersRepository.findActiveSessionsByUser(userId);
  }

  async revokeSession(sessionId: string): Promise<Session> {
    return this.usersRepository.removeSession(sessionId);
  }

  async revokeAllSessions(userId: string): Promise<void> {
    await this.usersRepository.removeAllSessionsForUser(userId);
  }

  async listDepartments(): Promise<Department[]> {
    return this.usersRepository.listDepartments();
  }

  async getDepartmentById(id: string): Promise<Department | null> {
    return this.usersRepository.getDepartmentById(id);
  }

  async upsertDepartment(id: string, data: Pick<Department, 'nameRu' | 'nameKz'>): Promise<Department> {
    return this.usersRepository.upsertDepartment(id, data);
  }

  // Поиск пользователей (админ)
  async searchUsers(params: {
    q?: string;
    departmentId?: string;
    role?: UserRole;
    page: number;
    pageSize: number;
  }): Promise<{ items: User[]; total: number }> {
    const page = Math.max(1, params.page);
    const size = Math.min(100, Math.max(1, params.pageSize));
    const skip = (page - 1) * size;

    return this.usersRepository.searchUsers({
      q: params.q,
      departmentId: params.departmentId,
      role: params.role,
      skip,
      take: size,
    });
  }

  // Мягкое удаление пользователя
  async softDeleteUser(id: string): Promise<void> {
    await this.usersRepository.softDeleteUser(id);
  }

  private normalizeIin(raw: string): string {
    const digits = raw.replace(/\D/g, '');

    if (digits.length !== 12) {
      throw new BadRequestException('Неверный формат ИИН');
    }

    return digits;
  }
}

import { Injectable } from '@nestjs/common';
import { Department, Prisma, Session, User } from '@prisma/client';

import { PrismaService } from '../../db/prisma.service';

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createUser(data: Prisma.UserUncheckedCreateInput): Promise<User> {
    return this.prisma.user.create({ data });
  }

  async updateUser(id: string, data: Prisma.UserUpdateInput): Promise<User> {
    return this.prisma.user.update({ where: { id }, data });
  }

  async findUserById(id: string): Promise<User | null> {
    return this.prisma.user.findFirst({ where: { id, deletedAt: null } });
  }

  async findUserByUsername(username: string): Promise<User | null> {
    return this.prisma.user.findFirst({ where: { username, deletedAt: null } });
  }

  async findUserByIin(iin: string): Promise<User | null> {
    return this.prisma.user.findFirst({ where: { iin, deletedAt: null } });
  }

  async listUsersByDepartment(departmentId: string | null): Promise<User[]> {
    return this.prisma.user.findMany({
      where: { departmentId, deletedAt: null },
      orderBy: { fullName: 'asc' },
    });
  }

  // Поиск/фильтр пользователей с пагинацией (без PII в логах)
  async searchUsers(params: {
    q?: string;
    departmentId?: string;
    role?: Prisma.EnumUserRoleFilter | User['role'];
    skip: number;
    take: number;
  }): Promise<{ items: User[]; total: number }> {
    const where: Prisma.UserWhereInput = { deletedAt: null };
    if (params.departmentId) {
      where.departmentId = params.departmentId;
    }
    if (params.role) {
      where.role = params.role as User['role'];
    }
    if (params.q) {
      const q = params.q.trim();
      where.OR = [
        { username: { contains: q, mode: 'insensitive' } },
        { fullName: { contains: q, mode: 'insensitive' } },
        { iin: { contains: q } },
        { email: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q } },
      ];
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({ where, orderBy: { fullName: 'asc' }, skip: params.skip, take: params.take }),
      this.prisma.user.count({ where }),
    ]);

    return { items, total };
  }

  async softDeleteUser(id: string): Promise<void> {
    await this.prisma.user.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  async createSession(data: Prisma.SessionUncheckedCreateInput): Promise<Session> {
    return this.prisma.session.create({ data });
  }

  async updateSession(id: string, data: Prisma.SessionUpdateInput): Promise<Session> {
    return this.prisma.session.update({ where: { id }, data });
  }

  async findSessionById(id: string): Promise<Session | null> {
    return this.prisma.session.findFirst({ where: { id, deletedAt: null } });
  }

  async findActiveSessionsByUser(userId: string): Promise<Session[]> {
    return this.prisma.session.findMany({
      where: { userId, deletedAt: null },
      orderBy: { lastUsedAt: 'desc' },
    });
  }

  async removeSession(id: string): Promise<Session> {
    return this.prisma.session.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async removeAllSessionsForUser(userId: string): Promise<Prisma.BatchPayload> {
    return this.prisma.session.updateMany({
      where: { userId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
  }

  async createDepartment(data: Prisma.DepartmentUncheckedCreateInput): Promise<Department> {
    return this.prisma.department.create({ data });
  }

  async listDepartments(): Promise<Department[]> {
    return this.prisma.department.findMany({
      where: { deletedAt: null },
      orderBy: { nameRu: 'asc' },
    });
  }

  async getDepartmentById(id: string): Promise<Department | null> {
    return this.prisma.department.findFirst({ where: { id, deletedAt: null } });
  }

  async upsertDepartment(
    id: string,
    data: Pick<Department, 'nameRu' | 'nameKz'>,
  ): Promise<Department> {
    return this.prisma.department.upsert({
      where: { id },
      update: { ...data },
      create: { id, ...data },
    });
  }
}

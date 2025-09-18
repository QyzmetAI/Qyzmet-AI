import { BadRequestException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { User } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { FastifyRequest } from 'fastify';

import { UsersService, UpdateUserInput } from '../users/users.service';
import { SimulatedIdentityDto } from './dto/simulated-identity.dto';
import { RequestScopedStrategy } from './simulated.strategy';

export abstract class BaseSimulatedStrategy extends PassportStrategy(RequestScopedStrategy) {
  protected constructor(
    name: string,
    protected readonly usersService: UsersService,
  ) {
    super(name);
  }

  protected getUsername(iin: string): string {
    return iin;
  }

  async validate(req: FastifyRequest): Promise<User> {
    const dto = this.parsePayload(req);
    const normalizedIin = normalizeIin(dto.iin);
    const departmentId = await this.resolveDepartment(dto.departmentId);

    let user = await this.usersService.getUserByIin(normalizedIin);

    if (!user) {
      user = await this.usersService.createUser({
        username: this.getUsername(normalizedIin),
        fullName: dto.fullName,
        iin: normalizedIin,
        departmentId: departmentId ?? undefined,
        passwordHash: null,
      });

      return user;
    }

    const updates: UpdateUserInput = {};

    if (user.fullName !== dto.fullName) {
      updates.fullName = dto.fullName;
    }

    if (departmentId !== undefined && user.departmentId !== departmentId) {
      updates.departmentId = departmentId ?? null;
    }

    if (Object.keys(updates).length > 0) {
      user = await this.usersService.updateUser(user.id, updates);
    }

    return user;
  }

  private parsePayload(req: FastifyRequest): SimulatedIdentityDto {
    const dto = plainToInstance(SimulatedIdentityDto, (req.body ?? {}) as Record<string, unknown>, {
      enableImplicitConversion: false,
    });

    const errors = validateSync(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
      validationError: { target: false },
    });

    if (errors.length > 0) {
      const messages = errors.flatMap((item) => Object.values(item.constraints ?? {}));
      throw new BadRequestException(messages[0] ?? 'Некорректные данные');
    }

    return dto;
  }

  private async resolveDepartment(departmentId?: string): Promise<string | null | undefined> {
    if (departmentId === undefined) {
      return undefined;
    }

    const department = await this.usersService.getDepartmentById(departmentId);

    if (!department) {
      throw new BadRequestException('Неизвестный департамент');
    }

    return department.id;
  }
}

function normalizeIin(iin: string): string {
  if (!/^\d{12}$/u.test(iin)) {
    throw new BadRequestException('Неверный формат ИИН');
  }

  if (!isControlDigitValid(iin)) {
    throw new BadRequestException('Неверный формат ИИН');
  }

  return iin;
}

function isControlDigitValid(iin: string): boolean {
  const digits = iin.split('').map((char) => Number.parseInt(char, 10));
  const weights1 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const weights2 = [3, 4, 5, 6, 7, 8, 9, 10, 11, 1, 2];

  const control = calculateControlDigit(digits, weights1);

  if (control !== 10) {
    return control === digits[11];
  }

  const controlFallback = calculateControlDigit(digits, weights2);

  if (controlFallback === 10) {
    return false;
  }

  return controlFallback === digits[11];
}

function calculateControlDigit(digits: number[], weights: number[]): number {
  const sum = digits.slice(0, 11).reduce((acc, digit, index) => acc + digit * weights[index], 0);
  return sum % 11;
}

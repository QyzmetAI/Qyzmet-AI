import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Case, CaseStatus, Prisma } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import type { FastifyRequest } from 'fastify';

import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/jwt.strategy';
import { PrismaService } from '../../db/prisma.service';

// Короткие комментарии на русском

class CreateCaseDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  summary?: string | null;

  @IsOptional()
  @IsEnum(CaseStatus)
  status?: CaseStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  priority?: number;
}

class UpdateCaseDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  summary?: string | null;

  @IsOptional()
  @IsEnum(CaseStatus)
  status?: CaseStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  priority?: number;
}

class ListCasesQueryDto {
  @IsOptional()
  @IsEnum(CaseStatus)
  status?: CaseStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  priority?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

interface AuthenticatedRequest extends FastifyRequest {
  user: AuthenticatedUser;
}

interface CaseResponseDto {
  id: string;
  title: string;
  summary: string | null;
  status: CaseStatus;
  priority: number;
  ownerId: string;
  createdAt: Date;
  updatedAt: Date;
}

@ApiTags('journal')
@ApiBearerAuth()
@Roles('employee', 'supervisor', 'admin')
@Controller({ path: 'cases', version: '1' })
export class CasesController {
  constructor(private readonly prisma: PrismaService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Создать кейс' })
  async createCase(@Body() dto: CreateCaseDto, @Req() req: AuthenticatedRequest): Promise<CaseResponseDto> {
    const user = req.user;
    const data: Prisma.CaseUncheckedCreateInput = {
      title: dto.title.trim(),
      summary: dto.summary?.trim() ?? null,
      status: dto.status ?? CaseStatus.NEW,
      priority: dto.priority ?? 3,
      ownerId: user.userId,
    };

    const item = await this.prisma.case.create({ data });
    return this.mapCase(item);
  }

  @Get()
  @ApiOperation({ summary: 'Список моих кейсов' })
  async listCases(@Query() query: ListCasesQueryDto, @Req() req: AuthenticatedRequest): Promise<CaseResponseDto[]> {
    const where: Prisma.CaseWhereInput = {
      deletedAt: null,
      ownerId: req.user.userId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
    };

    const take = query.limit ?? 50;
    const items = await this.prisma.case.findMany({ where, orderBy: { updatedAt: 'desc' }, take });
    return items.map((c) => this.mapCase(c));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Получить кейс по ID' })
  async getCase(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<CaseResponseDto> {
    const item = await this.ensureCaseAccess(id, req.user);
    return this.mapCase(item);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Обновить кейс' })
  async updateCase(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateCaseDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<CaseResponseDto> {
    const existing = await this.ensureCaseAccess(id, req.user);

    // Только владелец или супервизор/админ
    if (existing.ownerId !== req.user.userId && req.user.role === 'EMPLOYEE') {
      throw new ForbiddenException('Нет прав обновлять кейс');
    }

    const data: Prisma.CaseUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title.trim();
    if (dto.summary !== undefined) data.summary = dto.summary ? dto.summary.trim() : null;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.priority !== undefined) data.priority = dto.priority;

    const item = await this.prisma.case.update({ where: { id }, data });
    return this.mapCase(item);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Мягкое удаление кейса' })
  async deleteCase(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<void> {
    const existing = await this.ensureCaseAccess(id, req.user);

    if (existing.ownerId !== req.user.userId && req.user.role === 'EMPLOYEE') {
      throw new ForbiddenException('Нет прав удалять кейс');
    }

    await this.prisma.case.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  private async ensureCaseAccess(id: string, user: AuthenticatedUser): Promise<Case> {
    const item = await this.prisma.case.findFirst({ where: { id, deletedAt: null } });
    if (!item) throw new NotFoundException('Кейс не найден');

    if (item.ownerId !== user.userId && user.role === 'EMPLOYEE') {
      throw new ForbiddenException('Нет доступа к кейсу');
    }
    return item;
  }

  private mapCase(item: Case): CaseResponseDto {
    return {
      id: item.id,
      title: item.title,
      summary: item.summary ?? null,
      status: item.status,
      priority: item.priority,
      ownerId: item.ownerId,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }
}


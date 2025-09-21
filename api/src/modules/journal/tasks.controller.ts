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
import { PrismaService } from '../../db/prisma.service';
import { Case, Prisma, Task, TaskStatus } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import type { FastifyRequest } from 'fastify';
import type { AuthenticatedUser } from '../auth/jwt.strategy';
import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

// Короткие комментарии на русском

class CreateTaskDto {
  @IsUUID('4')
  caseId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  title!: string;

  @IsUUID('4')
  assigneeId!: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string | null; // ISO
}

class UpdateTaskDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  title?: string;

  @IsOptional()
  @IsUUID('4')
  assigneeId?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string | null;

  @IsOptional()
  @IsEnum(TaskStatus)
  status?: TaskStatus;
}

class ListTasksQueryDto {
  @IsOptional()
  @IsUUID('4')
  caseId?: string;

  @IsOptional()
  @IsEnum(TaskStatus)
  status?: TaskStatus;
}

interface AuthenticatedRequest extends FastifyRequest {
  user: AuthenticatedUser;
}

interface TaskResponseDto {
  id: string;
  caseId: string;
  title: string;
  assigneeId: string;
  dueDate: Date | null;
  status: TaskStatus;
  createdAt: Date;
  updatedAt: Date;
}

@ApiTags('journal')
@ApiBearerAuth()
@Roles('employee', 'supervisor', 'admin')
@Controller({ path: 'tasks', version: '1' })
export class TasksController {
  constructor(private readonly prisma: PrismaService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Создать задачу' })
  async createTask(@Body() dto: CreateTaskDto, @Req() req: AuthenticatedRequest): Promise<TaskResponseDto> {
    const user = req.user;
    const kase = await this.getCase(dto.caseId);

    // Только владелец кейса или супервизор/админ
    if (kase.ownerId !== user.userId && user.role === 'EMPLOYEE') {
      throw new ForbiddenException('Нет прав создавать задачи');
    }

    const data: Prisma.TaskUncheckedCreateInput = {
      caseId: dto.caseId,
      title: dto.title.trim(),
      assigneeId: dto.assigneeId,
      dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
      status: TaskStatus.OPEN,
    };

    const item = await this.prisma.task.create({ data });
    return this.mapTask(item);
  }

  @Get()
  @ApiOperation({ summary: 'Список задач (по делу/исполнителю)' })
  async listTasks(@Query() query: ListTasksQueryDto, @Req() req: AuthenticatedRequest): Promise<TaskResponseDto[]> {
    const user = req.user;
    const where: Prisma.TaskWhereInput = {
      deletedAt: null,
      ...(query.caseId ? { caseId: query.caseId } : {}),
      ...(query.status ? { status: query.status } : {}),
      // Сотрудник видит только назначенные себе или по своим кейсам
      ...(user.role === 'EMPLOYEE'
        ? {
            OR: [
              { assigneeId: user.userId },
              { case: { ownerId: user.userId } },
            ],
          }
        : {}),
    };

    const items = await this.prisma.task.findMany({ where, orderBy: { dueDate: 'asc' } });
    return items.map((t) => this.mapTask(t));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Получить задачу по ID' })
  async getTask(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<TaskResponseDto> {
    const item = await this.ensureTaskAccess(id, req.user);
    return this.mapTask(item);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Обновить задачу' })
  async updateTask(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateTaskDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<TaskResponseDto> {
    const task = await this.ensureTaskAccess(id, req.user);
    const kase = await this.getCase(task.caseId);

    // Правила: статус может менять исполнитель; остальные поля — владелец кейса/супервизор/админ
    const isOwner = kase.ownerId === req.user.userId;
    const isAssignee = task.assigneeId === req.user.userId;
    const isElevated = req.user.role !== 'EMPLOYEE';

    if (dto.status !== undefined && !(isAssignee || isOwner || isElevated)) {
      throw new ForbiddenException('Нет прав менять статус');
    }

    if ((dto.title !== undefined || dto.assigneeId !== undefined || dto.dueDate !== undefined) && !(isOwner || isElevated)) {
      throw new ForbiddenException('Нет прав обновлять поля задачи');
    }

    const data: Prisma.TaskUncheckedUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title.trim();
    if (dto.assigneeId !== undefined) data.assigneeId = dto.assigneeId;
    if (dto.dueDate !== undefined) data.dueDate = dto.dueDate ? new Date(dto.dueDate) : null;
    if (dto.status !== undefined) data.status = dto.status;

    const item = await this.prisma.task.update({ where: { id }, data });
    return this.mapTask(item);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Мягкое удаление задачи' })
  async deleteTask(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<void> {
    const task = await this.ensureTaskAccess(id, req.user);
    const kase = await this.getCase(task.caseId);

    if (kase.ownerId !== req.user.userId && req.user.role === 'EMPLOYEE') {
      throw new ForbiddenException('Нет прав удалять задачу');
    }

    await this.prisma.task.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  private async ensureTaskAccess(id: string, user: AuthenticatedUser): Promise<Task> {
    const item = await this.prisma.task.findFirst({ where: { id, deletedAt: null }, include: { case: true } });
    if (!item) throw new NotFoundException('Задача не найдена');

    // Сотрудник: исполнитель или владелец кейса
    if (user.role === 'EMPLOYEE') {
      if (item.assigneeId !== user.userId && (item.case as Case).ownerId !== user.userId) {
        throw new ForbiddenException('Нет доступа к задаче');
      }
    }

    return item as unknown as Task; // поля case не возвращаем наружу
  }

  private async getCase(id: string): Promise<Case> {
    const kase = await this.prisma.case.findFirst({ where: { id, deletedAt: null } });
    if (!kase) throw new NotFoundException('Кейс не найден');
    return kase;
  }

  private mapTask(item: Task): TaskResponseDto {
    return {
      id: item.id,
      caseId: item.caseId,
      title: item.title,
      assigneeId: item.assigneeId,
      dueDate: item.dueDate ?? null,
      status: item.status,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }
}

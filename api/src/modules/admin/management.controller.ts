import {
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
  Logger,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsDateString, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';

import { Roles } from '../../common/decorators/roles.decorator';
import { PrismaService } from '../../db/prisma.service';

// Админские контроллеры (советы, IM, аудит)

class ListTipsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

class CreateTipDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  titleRu!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  titleKz!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  bodyRu!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  bodyKz!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string | null;
}

class UpdateTipDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  titleRu?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  titleKz?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  bodyRu?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  bodyKz?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  displayOrder?: number;
}

class ReorderTipsDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string | null;

  @IsArray()
  @IsUUID('4', { each: true })
  orderedIds!: string[]; // новый порядок
}

class ListConversationsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

class ListReportedQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize?: number;
}

class ListAuditQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(128)
  action?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  entityType?: string;

  @IsOptional()
  @IsUUID('4')
  actorId?: string;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize?: number;
}

@ApiTags('admin')
@ApiBearerAuth()
@Roles('admin')
@Controller({ path: 'admin', version: '1' })
export class ManagementController {
  private readonly logger = new Logger(ManagementController.name);

  constructor(private readonly prisma: PrismaService) {}

  // Советы (tips)
  @Get('tips')
  @ApiOperation({ summary: 'Список советов (категория/сортировка)' })
  async listTips(@Query() query: ListTipsQueryDto): Promise<{ items: any[]; total: number; page: number; pageSize: number }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 50;
    const where = { deletedAt: null as Date | null, ...(query.category ? { category: query.category } : {}) };

    const [items, total] = await Promise.all([
      this.prisma.tip.findMany({
        where,
        orderBy: [{ category: 'asc' }, { displayOrder: 'asc' }, { createdAt: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.tip.count({ where }),
    ]);

    this.logger.debug(`admin.tips.list total=${total} page=${page} size=${pageSize}`);
    return { items, total, page, pageSize };
  }

  @Post('tips')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Создать совет' })
  async createTip(@Body() dto: CreateTipDto) {
    const category = dto.category?.trim() || null;
    const maxOrder = await this.prisma.tip.aggregate({
      where: { deletedAt: null, ...(category ? { category } : { category: null }) },
      _max: { displayOrder: true },
    });
    const nextOrder = (maxOrder._max.displayOrder ?? 0) + 1;

    const created = await this.prisma.tip.create({
      data: {
        titleRu: dto.titleRu.trim(),
        titleKz: dto.titleKz.trim(),
        bodyRu: dto.bodyRu.trim(),
        bodyKz: dto.bodyKz.trim(),
        category,
        displayOrder: nextOrder,
      },
    });
    this.logger.log(`admin.tips.create id=${created.id}`);
    return created;
  }

  @Patch('tips/:id')
  @ApiOperation({ summary: 'Обновить совет' })
  async updateTip(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() dto: UpdateTipDto) {
    const data: any = {};
    if (typeof dto.titleRu === 'string') data.titleRu = dto.titleRu.trim();
    if (typeof dto.titleKz === 'string') data.titleKz = dto.titleKz.trim();
    if (typeof dto.bodyRu === 'string') data.bodyRu = dto.bodyRu.trim();
    if (typeof dto.bodyKz === 'string') data.bodyKz = dto.bodyKz.trim();
    if (typeof dto.category !== 'undefined') data.category = dto.category ? String(dto.category).trim() : null;
    if (typeof dto.displayOrder === 'number') data.displayOrder = dto.displayOrder;

    const updated = await this.prisma.tip.update({ where: { id }, data });
    this.logger.log(`admin.tips.update id=${id}`);
    return updated;
  }

  @Patch('tips/reorder')
  @ApiOperation({ summary: 'Переупорядочить советы в категории' })
  async reorderTips(@Body() dto: ReorderTipsDto): Promise<{ updated: number }> {
    const ids = dto.orderedIds;
    await this.prisma.$transaction(
      ids.map((id, index) =>
        this.prisma.tip.update({
          where: { id },
          data: { displayOrder: index },
        }),
      ),
    );
    this.logger.warn(`admin.tips.reorder count=${ids.length}`);
    return { updated: ids.length };
  }

  @Delete('tips/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Удалить совет (soft delete)' })
  async deleteTip(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string): Promise<void> {
    await this.prisma.tip.update({ where: { id }, data: { deletedAt: new Date() } });
    this.logger.warn(`admin.tips.delete id=${id}`);
  }

  // IM
  @Get('im/conversations')
  @ApiOperation({ summary: 'Список бесед (open), с пейджингом' })
  async listConversations(@Query() query: ListConversationsQueryDto): Promise<{ items: any[]; total: number; page: number; pageSize: number }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where = { deletedAt: null as Date | null };

    const [items, total] = await Promise.all([
      this.prisma.imConversation.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: { id: true, title: true, createdAt: true, updatedAt: true },
      }),
      this.prisma.imConversation.count({ where }),
    ]);

    const withMembers = await Promise.all(
      items.map(async (c) => {
        const members = await this.prisma.imMembership.count({ where: { conversationId: c.id, deletedAt: null } });
        return { ...c, members };
      }),
    );

    this.logger.debug(`admin.im.conversations.list total=${total} page=${page} size=${pageSize}`);
    return { items: withMembers, total, page, pageSize };
  }

  @Patch('im/conversations/:id/close')
  @ApiOperation({ summary: 'Закрыть беседу (soft delete)' })
  async closeConversation(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string): Promise<{ id: string; closedAt: string } | { alreadyClosed: true }> {
    const res = await this.prisma.imConversation.updateMany({ where: { id, deletedAt: null }, data: { deletedAt: new Date() } });
    if (res.count === 0) {
      return { alreadyClosed: true };
    }
    this.logger.warn(`admin.im.conversation.close id=${id}`);
    return { id, closedAt: new Date().toISOString() };
  }

  // Жалобы (ответы наставника)
  @Get('chats/reported')
  @ApiOperation({ summary: 'Список сообщений с жалобой' })
  async listReported(@Query() query: ListReportedQueryDto): Promise<{ items: any[]; total: number; page: number; pageSize: number }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 50;

    const where = { deletedAt: null as Date | null, reported: true };
    const [items, total] = await Promise.all([
      this.prisma.chatMessage.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: { id: true, chatId: true, createdAt: true, updatedAt: true, meta: true },
      }),
      this.prisma.chatMessage.count({ where }),
    ]);

    this.logger.debug(`admin.chats.reported total=${total} page=${page} size=${pageSize}`);
    return { items, total, page, pageSize };
  }

  // Аудит
  @Get('audit')
  @ApiOperation({ summary: 'Просмотр аудита (immutable)' })
  async listAudit(@Query() query: ListAuditQueryDto): Promise<{ items: any[]; total: number; page: number; pageSize: number }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 50;

    const where: any = { deletedAt: null };
    if (query.action) where.action = query.action;
    if (query.entityType) where.entityType = query.entityType;
    if (query.actorId) where.actorId = query.actorId;
    if (query.from || query.to) {
      where.createdAt = {} as any;
      if (query.from) (where.createdAt as any).gte = new Date(query.from);
      if (query.to) (where.createdAt as any).lte = new Date(query.to);
    }

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: { id: true, createdAt: true, action: true, entityType: true, entityId: true, ip: true, actorId: true, data: true },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    this.logger.debug(`admin.audit.list total=${total} page=${page} size=${pageSize}`);
    return { items, total, page, pageSize };
  }
}


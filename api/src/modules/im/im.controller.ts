import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
  Logger,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ImAttachmentType, ImConversation, ImMemberRole } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsArray, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateNested } from 'class-validator';
import type { FastifyRequest } from 'fastify';

import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/jwt.strategy';
import { ImService } from './im.service';
import { ReadReceiptsService } from './read-receipts.service';
import { AttachmentsGuard } from './attachments.guard';
import { ImRateLimitGuard } from './rate-limit.guard';

// Короткие DTO (RU-комменты)
class CreateConversationDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  title?: string;

  @IsArray()
  @IsUUID('4', { each: true })
  memberIds!: string[]; // кроме инициатора
}

class AttachmentDto {
  @IsEnum(ImAttachmentType)
  type!: ImAttachmentType;

  @IsOptional()
  @IsUUID('4')
  templateId?: string;

  @IsOptional()
  @IsUUID('4')
  chatId?: string;

  @IsOptional()
  @IsUUID('4')
  chatMessageId?: string;
}

class SendMessageDto {
  @IsUUID('4')
  conversationId!: string;

  @IsUUID('4')
  clientMsgId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  text!: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AttachmentDto)
  attachments?: AttachmentDto[];
}

class ReadMessageDto {
  @IsUUID('4')
  messageId!: string;
}

interface AuthenticatedRequest extends FastifyRequest {
  user: AuthenticatedUser;
}

@ApiTags('im')
@ApiBearerAuth()
@Roles('employee', 'supervisor', 'admin')
@Controller({ path: 'im', version: '1' })
export class ImController {
  constructor(
    private readonly imService: ImService,
    private readonly readReceipts: ReadReceiptsService,
  ) {}
  private readonly logger = new Logger(ImController.name);

  @Post('conversations')
  @HttpCode(HttpStatus.CREATED)
  async createConversation(@Body() dto: CreateConversationDto, @Req() req: AuthenticatedRequest): Promise<ImConversation> {
    const userId = req.user.userId;
    const uniqueMemberIds = Array.from(new Set(dto.memberIds.filter((id) => id !== userId)));
    if (uniqueMemberIds.length === 0) {
      throw new BadRequestException('Нужен хотя бы один участник');
    }

    const conversation = await this.imService.createConversation({
      title: dto.title ?? null,
      createdById: userId,
    });
    await this.imService.addMembers([
      { conversationId: conversation.id, userId, role: ImMemberRole.ADMIN },
      ...uniqueMemberIds.map((id) => ({ conversationId: conversation.id, userId: id, role: ImMemberRole.MEMBER })),
    ]);

    return conversation;
  }

  @Post('messages')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(AttachmentsGuard, ImRateLimitGuard)
  async sendMessage(@Body() dto: SendMessageDto, @Req() req: AuthenticatedRequest) {
    const userId = req.user.userId;
    const isMember = await this.imService.isMember(userId, dto.conversationId);
    if (!isMember) {
      throw new ForbiddenException('Нет доступа к беседе');
    }

    // Базовая валидация вложений (схема соответствует БД CHECK)
    (dto.attachments ?? []).forEach((a) => {
      if (a.type === ImAttachmentType.TEMPLATE && !a.templateId) {
        throw new BadRequestException('templateId обязателен для type=template');
      }
      if (a.type === ImAttachmentType.AI_MESSAGE && (!a.chatId || !a.chatMessageId)) {
        throw new BadRequestException('chatId и chatMessageId обязательны для type=ai_message');
      }
    });

    const message = await this.imService.createMessage(
      {
        conversationId: dto.conversationId,
        senderId: userId,
        text: dto.text,
        clientMsgId: dto.clientMsgId,
      },
      (dto.attachments ?? []).map((a) => ({
        type: a.type,
        templateId: a.templateId ?? null,
        chatId: a.chatId ?? null,
        chatMessageId: a.chatMessageId ?? null,
      })),
    );

    return message;
  }

  @Post('read')
  @HttpCode(HttpStatus.NO_CONTENT)
  async markRead(@Body() dto: ReadMessageDto, @Req() req: AuthenticatedRequest) {
    const userId = req.user.userId;
    // Проверим доступ по сообщению
    const msg = await this.imService.findMessageById(dto.messageId);
    if (!msg) {
      throw new BadRequestException('Сообщение не найдено');
    }
    const isMember = await this.imService.isMember(userId, msg.conversationId);
    if (!isMember) {
      throw new ForbiddenException('Нет доступа к беседе');
    }

    await this.imService.upsertReadReceipt({ messageId: dto.messageId, userId, readAt: new Date() });
  }

  @Get('messages/:id/attachments')
  async listAttachments(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Req() req: AuthenticatedRequest) {
    const msg = await this.imService.findMessageById(id);
    if (!msg) {
      throw new BadRequestException('Сообщение не найдено');
    }

    const isMember = await this.imService.isMember(req.user.userId, msg.conversationId);
    if (!isMember) {
      throw new ForbiddenException('Нет доступа к беседе');
    }

    return this.imService.listAttachments(id);
  }

  @Get('unread')
  async getUnread(@Req() req: AuthenticatedRequest) {
    const userId = req.user.userId;
    const items = await this.readReceipts.getUnreadCounters(userId);
    // Минимальная телеметрия
    this.logger.debug(`im.unread user=${userId} conversations=${items.length}`);
    return { items };
  }
}

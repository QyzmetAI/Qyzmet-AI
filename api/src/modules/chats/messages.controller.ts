import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ChatMessage } from '@prisma/client';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import type { FastifyRequest } from 'fastify';

import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/jwt.strategy';
import { ChatsService } from './chats.service';

class ReportMessageDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

interface AuthenticatedRequest extends FastifyRequest {
  user: AuthenticatedUser;
}

interface ChatMessageResponseDto {
  id: string;
  chatId: string;
  authorId: string | null;
  role: string;
  contentMarkdown: string;
  meta: unknown;
  createdAt: Date;
  updatedAt: Date;
  reported: boolean;
}

@ApiTags('chats')
@ApiBearerAuth()
@Roles('employee', 'supervisor', 'admin')
@Controller({ path: 'chats/:chatId/messages', version: '1' })
export class MessagesController {
  constructor(private readonly chatsService: ChatsService) {}

  @Post(':messageId/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Архивировать сообщение наставника' })
  async archiveMessage(
    @Param('chatId', new ParseUUIDPipe({ version: '4' })) chatId: string,
    @Param('messageId', new ParseUUIDPipe({ version: '4' })) messageId: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<ChatMessageResponseDto> {
    const message = await this.ensureMessageAccess(chatId, messageId, req.user.userId);
    const updated = await this.chatsService.archiveMessage(message.id, req.user.userId);

    return this.mapMessage(updated);
  }

  @Post(':messageId/report')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Пометить сообщение жалобой' })
  async reportMessage(
    @Param('chatId', new ParseUUIDPipe({ version: '4' })) chatId: string,
    @Param('messageId', new ParseUUIDPipe({ version: '4' })) messageId: string,
    @Body() dto: ReportMessageDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<ChatMessageResponseDto> {
    const message = await this.ensureMessageAccess(chatId, messageId, req.user.userId);
    const updated = await this.chatsService.reportMessage(message.id, req.user.userId, dto.reason);

    return this.mapMessage(updated);
  }

  @Delete(':messageId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Удалить сообщение наставника' })
  async deleteMessage(
    @Param('chatId', new ParseUUIDPipe({ version: '4' })) chatId: string,
    @Param('messageId', new ParseUUIDPipe({ version: '4' })) messageId: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<void> {
    const message = await this.ensureMessageAccess(chatId, messageId, req.user.userId);
    await this.chatsService.softDeleteMessage(message.id, req.user.userId);
  }

  private async ensureMessageAccess(chatId: string, messageId: string, userId: string): Promise<ChatMessage> {
    const chat = await this.chatsService.getChatById(chatId);

    if (chat.ownerId !== userId) {
      throw new ForbiddenException('Нет доступа к чату');
    }

    const message = await this.chatsService.getMessageById(messageId);

    if (message.chatId !== chat.id) {
      throw new ForbiddenException('Нет доступа к сообщению');
    }

    return message;
  }

  private mapMessage(message: ChatMessage): ChatMessageResponseDto {
    return {
      id: message.id,
      chatId: message.chatId,
      authorId: message.authorId,
      role: message.role,
      contentMarkdown: message.contentMarkdown,
      meta: message.meta ?? null,
      createdAt: message.createdAt,
      updatedAt: message.updatedAt,
      reported: message.reported,
    };
  }
}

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
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Chat, ChatMessage, ChatMessageRole, LanguageCode } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { FastifyRequest } from 'fastify';

import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/jwt.strategy';
import { ChatsService } from './chats.service';

const USER_MESSAGES_LIMIT = 10;
const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;

class CreateChatDto {
  @IsOptional()
  @IsEnum(LanguageCode)
  lang?: LanguageCode;
}

class CreateChatResponseDto {
  id!: string;
  lang!: LanguageCode;
}

class ListMessagesQueryDto {
  @IsOptional()
  @IsUUID('4')
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  limit?: number;
}

class CreateMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  contentMarkdown!: string;
}

interface AuthenticatedRequest extends FastifyRequest {
  user: AuthenticatedUser;
}

interface ChatMessageResponseDto {
  id: string;
  chatId: string;
  authorId: string | null;
  role: ChatMessageRole;
  contentMarkdown: string;
  meta: unknown;
  createdAt: Date;
  updatedAt: Date;
}

@ApiTags('chats')
@ApiBearerAuth()
@Roles('employee', 'supervisor', 'admin')
@Controller({ path: 'chats', version: '1' })
export class ChatsController {
  constructor(private readonly chatsService: ChatsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Создать новый чат' })
  async createChat(@Body() dto: CreateChatDto, @Req() req: AuthenticatedRequest): Promise<CreateChatResponseDto> {
    const user = req.user;
    const lang = dto.lang ?? LanguageCode.RU;

    const chat = await this.chatsService.createChat({
      ownerId: user.userId,
      lang,
    });

    return {
      id: chat.id,
      lang: chat.lang,
    };
  }

  @Get(':id/messages')
  @ApiOperation({ summary: 'Получить сообщения чата' })
  async listMessages(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Query() query: ListMessagesQueryDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<ChatMessageResponseDto[]> {
    const chat = await this.ensureChatAccess(id, req.user.userId);
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;

    const messages = await this.chatsService.listMessages({
      chatId: chat.id,
      cursor: query.cursor,
      take: limit,
    });

    return messages.map((item) => this.mapMessage(item));
  }

  @Post(':id/messages')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Отправить сообщение в чат' })
  async createMessage(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CreateMessageDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<ChatMessageResponseDto> {
    const chat = await this.ensureChatAccess(id, req.user.userId);

    if (chat.archived) {
      throw new BadRequestException('Чат архивирован');
    }

    const userMessages = await this.chatsService.countUserMessages(chat.id);
    if (userMessages >= USER_MESSAGES_LIMIT) {
      throw new BadRequestException({ message: 'Лимит сообщений в чате достигнут (10)', errorCode: 'CHAT_MSG_LIMIT_REACHED' });
    }

    const message = await this.chatsService.createMessage({
      chatId: chat.id,
      authorId: req.user.userId,
      role: ChatMessageRole.USER,
      contentMarkdown: dto.contentMarkdown,
    });

    return this.mapMessage(message);
  }

  private async ensureChatAccess(chatId: string, userId: string): Promise<Chat> {
    const chat = await this.chatsService.getChatById(chatId);

    if (chat.ownerId !== userId) {
      throw new ForbiddenException('Нет доступа к чату');
    }

    return chat;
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
    };
  }
}

import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Chat, ChatMessage, ChatMessageRole, Citation, LanguageCode, Prisma } from '@prisma/client';

import {
  ChatsRepository,
  CitationPayload,
  ListChatMessagesOptions,
  ListChatsOptions,
} from './chats.repository';

type MessageMeta = Record<string, unknown> & {
  archived?: boolean;
  archivedAt?: string;
  archivedBy?: string;
  reported?: boolean;
  reportedAt?: string;
  reportedBy?: string;
  reportReason?: string;
  deleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
};

export interface CreateChatInput {
  id?: string;
  ownerId: string;
  lang?: LanguageCode;
  archived?: boolean;
}

export interface CreateMessageInput {
  id?: string;
  chatId: string;
  authorId?: string | null;
  role: ChatMessageRole;
  contentMarkdown: string;
  meta?: Prisma.InputJsonValue | null;
  reported?: boolean;
}

export interface ReplaceCitationsInput {
  chatMessageId: string;
  citations: Array<{
    docCode: string;
    docName: string;
    effectiveFrom?: Date | null;
    articleNum?: string | null;
    articleTitle?: string | null;
    pages?: number[];
    score: number;
  }>;
}

@Injectable()
export class ChatsService {
  private readonly logger = new Logger(ChatsService.name);

  constructor(private readonly repository: ChatsRepository) {}

  async createChat(payload: CreateChatInput): Promise<Chat> {
    const lang = payload.lang ?? LanguageCode.RU;

    return this.repository.createChat({
      id: payload.id,
      ownerId: payload.ownerId,
      lang,
      archived: payload.archived ?? false,
    });
  }

  async archiveChat(chatId: string): Promise<Chat> {
    return this.repository.updateChat(chatId, { archived: true });
  }

  async restoreChat(chatId: string): Promise<Chat> {
    return this.repository.updateChat(chatId, { archived: false });
  }

  async getChatById(chatId: string): Promise<Chat> {
    const chat = await this.repository.findChatById(chatId);

    if (!chat) {
      throw new NotFoundException('Чат не найден');
    }

    return chat;
  }

  async listChats(ownerId: string, options?: ListChatsOptions): Promise<Chat[]> {
    return this.repository.listChatsByOwner(ownerId, options);
  }

  async listMessages(options: ListChatMessagesOptions): Promise<ChatMessage[]> {
    return this.repository.listMessagesByChat(options);
  }

  async countUserMessages(chatId: string): Promise<number> {
    return this.repository.countUserMessages(chatId);
  }

  async createMessage(payload: CreateMessageInput): Promise<ChatMessage> {
    const content = payload.contentMarkdown?.trim();

    if (!content) {
      throw new BadRequestException('Пустое сообщение запрещено');
    }

    if (payload.role === ChatMessageRole.USER && !payload.authorId) {
      throw new BadRequestException('Требуется автор сообщения');
    }

    const metaValue: Prisma.ChatMessageUncheckedCreateInput['meta'] =
      payload.meta === null || payload.meta === undefined ? Prisma.JsonNull : payload.meta;

    const createInput: Prisma.ChatMessageUncheckedCreateInput = {
      id: payload.id,
      chatId: payload.chatId,
      authorId: payload.role === ChatMessageRole.USER ? payload.authorId! : null,
      role: payload.role,
      contentMarkdown: content,
      meta: metaValue,
      reported: payload.reported ?? false,
    };

    return this.repository.createMessage(createInput);
  }

  async getMessageById(messageId: string): Promise<ChatMessage> {
    const message = await this.repository.findMessageById(messageId);

    if (!message) {
      throw new NotFoundException('Сообщение не найдено');
    }

    return message;
  }

  async archiveMessage(messageId: string, userId: string): Promise<ChatMessage> {
    const message = await this.getMessageById(messageId);

    if (message.role !== ChatMessageRole.ASSISTANT) {
      throw new BadRequestException('Действие доступно только для ответов наставника');
    }

    const meta = this.normalizeMessageMeta(message.meta);
    if (meta.archived === true) {
      return message;
    }

    const timestamp = new Date().toISOString();
    const nextMeta: MessageMeta = {
      ...meta,
      archived: true,
      archivedAt: timestamp,
      archivedBy: userId,
    };

    const updated = await this.repository.updateMessage(messageId, {
      meta: this.prepareMeta(nextMeta),
    });

    this.logger.debug(`chat.message.archive user=${userId} chat=${message.chatId} message=${message.id}`);

    return updated;
  }

  async reportMessage(messageId: string, userId: string, reason?: string | null): Promise<ChatMessage> {
    const message = await this.getMessageById(messageId);

    if (message.role !== ChatMessageRole.ASSISTANT) {
      throw new BadRequestException('Действие доступно только для ответов наставника');
    }

    if (message.reported) {
      return message;
    }

    const trimmedReason = reason?.trim() ?? null;
    const timestamp = new Date().toISOString();
    const meta = this.normalizeMessageMeta(message.meta);
    const nextMeta: MessageMeta = {
      ...meta,
      reported: true,
      reportedAt: timestamp,
      reportedBy: userId,
      ...(trimmedReason ? { reportReason: trimmedReason } : {}),
    };

    const updated = await this.repository.updateMessage(messageId, {
      reported: true,
      meta: this.prepareMeta(nextMeta),
    });

    this.logger.warn(`chat.message.report user=${userId} chat=${message.chatId} message=${message.id}`);

    return updated;
  }

  async softDeleteMessage(messageId: string, userId: string): Promise<void> {
    const message = await this.getMessageById(messageId);

    if (message.role !== ChatMessageRole.ASSISTANT) {
      throw new BadRequestException('Действие доступно только для ответов наставника');
    }

    const timestamp = new Date().toISOString();
    const meta = this.normalizeMessageMeta(message.meta);
    const nextMeta: MessageMeta = {
      ...meta,
      deleted: true,
      deletedAt: timestamp,
      deletedBy: userId,
    };

    await this.repository.updateMessage(messageId, {
      meta: this.prepareMeta(nextMeta),
    });
    await this.repository.markMessageDeleted(messageId);

    this.logger.log(`chat.message.delete user=${userId} chat=${message.chatId} message=${message.id}`);
  }

  async markMessageDeleted(messageId: string): Promise<ChatMessage> {
    return this.repository.markMessageDeleted(messageId);
  }

  async replaceCitations(payload: ReplaceCitationsInput): Promise<void> {
    const normalized: CitationPayload[] = payload.citations.map((item) => {
      const docCode = item.docCode?.trim() ?? '';
      const docName = item.docName?.trim() ?? '';

      if (!docCode || !docName) {
        throw new BadRequestException('Код и название документа обязательны');
      }

      if (item.score < 0 || item.score > 1) {
        throw new BadRequestException('Оценка должна быть в диапазоне 0..1');
      }

      const pages = Array.isArray(item.pages)
        ? item.pages.filter((page) => Number.isInteger(page)).slice(0, 2)
        : [];

      return {
        docCode,
        docName,
        effectiveFrom: item.effectiveFrom ?? null,
        articleNum: item.articleNum?.trim() ?? null,
        articleTitle: item.articleTitle?.trim() ?? null,
        pages,
        score: new Prisma.Decimal(item.score),
      };
    });

    await this.repository.replaceCitations(payload.chatMessageId, normalized);
  }

  async getCitations(messageId: string): Promise<Citation[]> {
    return this.repository.getCitationsByMessage(messageId);
  }

  private normalizeMessageMeta(meta: Prisma.JsonValue | null | undefined): MessageMeta {
    if (meta == null || (meta as any) === Prisma.JsonNull) {
      return {} as MessageMeta;
    }

    if (typeof meta !== 'object' || Array.isArray(meta)) {
      return {} as MessageMeta;
    }

    return { ...(meta as Record<string, unknown>) } as MessageMeta;
  }

  private prepareMeta(meta: MessageMeta): Prisma.InputJsonValue {
    return JSON.parse(JSON.stringify(meta)) as Prisma.InputJsonValue;
  }
}

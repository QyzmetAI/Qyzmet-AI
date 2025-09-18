import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Chat, ChatMessage, ChatMessageRole, Citation, LanguageCode, Prisma } from '@prisma/client';

import {
  ChatsRepository,
  CitationPayload,
  ListChatMessagesOptions,
  ListChatsOptions,
} from './chats.repository';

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
  meta?: Prisma.JsonValue | null;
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

    const createInput: Prisma.ChatMessageUncheckedCreateInput = {
      id: payload.id,
      chatId: payload.chatId,
      authorId: payload.role === ChatMessageRole.USER ? payload.authorId! : null,
      role: payload.role,
      contentMarkdown: content,
      meta: payload.meta ?? null,
      reported: payload.reported ?? false,
    };

    return this.repository.createMessage(createInput);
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
}

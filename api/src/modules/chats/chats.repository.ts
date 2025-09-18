import { Injectable } from '@nestjs/common';
import { Chat, ChatMessage, ChatMessageRole, Citation, Prisma } from '@prisma/client';

import { PrismaService } from '../../db/prisma.service';

export interface ListChatsOptions {
  includeArchived?: boolean;
}

export interface ListChatMessagesOptions {
  chatId: string;
  cursor?: string;
  take?: number;
}

export type CitationPayload = Omit<Prisma.CitationCreateManyInput, 'chatMessageId'>;

@Injectable()
export class ChatsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createChat(data: Prisma.ChatUncheckedCreateInput): Promise<Chat> {
    return this.prisma.chat.create({ data });
  }

  async updateChat(id: string, data: Prisma.ChatUpdateInput): Promise<Chat> {
    return this.prisma.chat.update({ where: { id }, data });
  }

  async findChatById(id: string): Promise<Chat | null> {
    return this.prisma.chat.findFirst({ where: { id, deletedAt: null } });
  }

  async listChatsByOwner(ownerId: string, options?: ListChatsOptions): Promise<Chat[]> {
    return this.prisma.chat.findMany({
      where: {
        ownerId,
        deletedAt: null,
        ...(options?.includeArchived ? {} : { archived: false }),
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async createMessage(data: Prisma.ChatMessageUncheckedCreateInput): Promise<ChatMessage> {
    return this.prisma.$transaction(async (tx) => {
      const message = await tx.chatMessage.create({ data });

      await tx.chat.update({
        where: { id: data.chatId },
        data: { updatedAt: message.createdAt },
      });

      return message;
    });
  }

  async updateMessage(id: string, data: Prisma.ChatMessageUpdateInput): Promise<ChatMessage> {
    return this.prisma.chatMessage.update({ where: { id }, data });
  }

  async findMessageById(id: string): Promise<ChatMessage | null> {
    return this.prisma.chatMessage.findFirst({ where: { id, deletedAt: null } });
  }

  async listMessagesByChat(options: ListChatMessagesOptions): Promise<ChatMessage[]> {
    const { chatId, cursor, take = 50 } = options;

    return this.prisma.chatMessage.findMany({
      where: { chatId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
      take,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
  }

  async countUserMessages(chatId: string): Promise<number> {
    return this.prisma.chatMessage.count({
      where: { chatId, role: ChatMessageRole.USER, deletedAt: null },
    });
  }

  async markMessageDeleted(id: string): Promise<ChatMessage> {
    return this.prisma.chatMessage.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async replaceCitations(chatMessageId: string, citations: CitationPayload[]): Promise<void> {
    const operations: Prisma.PrismaPromise<unknown>[] = [
      this.prisma.citation.deleteMany({ where: { chatMessageId } }),
    ];

    if (citations.length > 0) {
      operations.push(
        this.prisma.citation.createMany({
          data: citations.map((item) => ({
            ...item,
            chatMessageId,
          })),
        }),
      );
    }

    await this.prisma.$transaction(operations);
  }

  async getCitationsByMessage(chatMessageId: string): Promise<Citation[]> {
    return this.prisma.citation.findMany({
      where: { chatMessageId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });
  }
}

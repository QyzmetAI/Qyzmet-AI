import { Injectable } from '@nestjs/common';
import {
  ImAttachment,
  ImConversation,
  ImMembership,
  ImMessage,
  ImReadReceipt,
  Prisma,
} from '@prisma/client';

import { PrismaService } from '../../db/prisma.service';

export type ImAttachmentPayload = Omit<Prisma.ImAttachmentUncheckedCreateInput, 'messageId'>;

@Injectable()
export class ImRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createConversation(data: Prisma.ImConversationUncheckedCreateInput): Promise<ImConversation> {
    return this.prisma.imConversation.create({ data });
  }

  async findConversationById(id: string): Promise<ImConversation | null> {
    return this.prisma.imConversation.findFirst({ where: { id, deletedAt: null } });
  }

  async createMemberships(data: Prisma.ImMembershipUncheckedCreateInput[]): Promise<void> {
    if (data.length === 0) {
      return;
    }

    await this.prisma.imMembership.createMany({ data, skipDuplicates: true });
  }

  async createMessage(
    data: Prisma.ImMessageUncheckedCreateInput,
    attachments: ImAttachmentPayload[] = [],
  ): Promise<ImMessage> {
    return this.prisma.$transaction(async (tx) => {
      const message = await tx.imMessage.create({ data });

      if (attachments.length > 0) {
        await tx.imAttachment.createMany({
          data: attachments.map((item) => ({
            ...item,
            messageId: message.id,
          })),
        });
      }

      await tx.imConversation.update({
        where: { id: data.conversationId },
        data: { updatedAt: message.createdAt },
      });

      return message;
    });
  }

  async findMessageById(id: string): Promise<ImMessage | null> {
    return this.prisma.imMessage.findFirst({ where: { id, deletedAt: null } });
  }

  async listAttachments(messageId: string): Promise<ImAttachment[]> {
    return this.prisma.imAttachment.findMany({
      where: { messageId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });
  }

  async upsertReadReceipt(data: Prisma.ImReadReceiptUncheckedCreateInput): Promise<ImReadReceipt> {
    return this.prisma.imReadReceipt.upsert({
      where: {
        messageId_userId: {
          messageId: data.messageId,
          userId: data.userId,
        },
      },
      update: {
        readAt: data.readAt ?? new Date(),
        deletedAt: null,
      },
      create: data,
    });
  }

  // Проверка членства пользователя в беседе
  async isMember(userId: string, conversationId: string): Promise<boolean> {
    const membership = await this.prisma.imMembership.findFirst({
      where: { userId, conversationId, deletedAt: null },
      select: { id: true },
    });
    return !!membership;
  }
}

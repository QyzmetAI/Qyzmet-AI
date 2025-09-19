import { Injectable } from '@nestjs/common';
import {
  ImAttachment,
  ImConversation,
  ImMessage,
  ImReadReceipt,
  Prisma,
} from '@prisma/client';

import { ImAttachmentPayload, ImRepository } from './im.repository';

@Injectable()
export class ImService {
  constructor(private readonly repository: ImRepository) {}

  createConversation(data: Prisma.ImConversationUncheckedCreateInput): Promise<ImConversation> {
    return this.repository.createConversation(data);
  }

  findConversationById(id: string): Promise<ImConversation | null> {
    return this.repository.findConversationById(id);
  }

  addMembers(data: Prisma.ImMembershipUncheckedCreateInput[]): Promise<void> {
    return this.repository.createMemberships(data);
  }

  createMessage(
    data: Prisma.ImMessageUncheckedCreateInput,
    attachments: ImAttachmentPayload[] = [],
  ): Promise<ImMessage> {
    return this.repository.createMessage(data, attachments);
  }

  findMessageById(id: string): Promise<ImMessage | null> {
    return this.repository.findMessageById(id);
  }

  listAttachments(messageId: string): Promise<ImAttachment[]> {
    return this.repository.listAttachments(messageId);
  }

  upsertReadReceipt(data: Prisma.ImReadReceiptUncheckedCreateInput): Promise<ImReadReceipt> {
    return this.repository.upsertReadReceipt(data);
  }

  // Проверка членства
  async isMember(userId: string, conversationId: string): Promise<boolean> {
    return this.repository.isMember(userId, conversationId);
  }
}

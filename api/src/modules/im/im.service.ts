import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import {
  ChatMessageRole,
  ImAttachment,
  ImAttachmentType,
  ImConversation,
  ImMessage,
  ImReadReceipt,
  Prisma,
} from '@prisma/client';

import { ImAttachmentPayload, ImRepository } from './im.repository';
import { TemplatesService } from '../templates/templates.service';
import { ChatsService } from '../chats/chats.service';

@Injectable()
export class ImService {
  constructor(
    private readonly repository: ImRepository,
    private readonly templates: TemplatesService,
    private readonly chats: ChatsService,
  ) {}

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

  // Валидация ссылочных вложений (template | ai_message)
  async validateAttachments(
    userId: string,
    attachments: Array<{ type: ImAttachmentType; templateId?: string | null; chatId?: string | null; chatMessageId?: string | null }>,
  ): Promise<void> {
    if (!attachments || attachments.length === 0) return;

    for (const a of attachments) {
      if (a.type === ImAttachmentType.TEMPLATE) {
        if (!a.templateId) {
          throw new BadRequestException('templateId обязателен для type=template');
        }
        // Проверяем существование шаблона (доступ общий внутри системы)
        await this.templates.getTemplateById(a.templateId);
      }

      if (a.type === ImAttachmentType.AI_MESSAGE) {
        if (!a.chatId || !a.chatMessageId) {
          throw new BadRequestException('chatId и chatMessageId обязательны для type=ai_message');
        }

        const chat = await this.chats.getChatById(a.chatId);
        if (chat.ownerId !== userId) {
          throw new ForbiddenException('Нет доступа к чату');
        }

        const msg = await this.chats.getMessageById(a.chatMessageId);
        if (msg.chatId !== chat.id) {
          throw new BadRequestException('Сообщение не принадлежит чату');
        }

        if (msg.role !== ChatMessageRole.ASSISTANT) {
          throw new BadRequestException('Можно прикреплять только ответы ИИ');
        }
      }
    }
  }
}

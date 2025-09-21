import { BadRequestException, CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ImAttachmentType } from '@prisma/client';

import { ImService } from './im.service';

type IncomingAttachment = {
  type: ImAttachmentType;
  templateId?: string | null;
  chatId?: string | null;
  chatMessageId?: string | null;
};

@Injectable()
export class AttachmentsGuard implements CanActivate {
  constructor(private readonly im: ImService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<any>();
    const userId: string | undefined = req?.user?.userId;
    const attachments: IncomingAttachment[] = Array.isArray(req?.body?.attachments)
      ? req.body.attachments
      : [];

    if (!userId) {
      throw new BadRequestException('Нет пользователя в запросе');
    }

    // Быстрая проверка структуры
    for (const a of attachments) {
      if (!a || typeof a !== 'object' || !a.type) {
        throw new BadRequestException('Некорректное вложение');
      }
      if (a.type === ImAttachmentType.TEMPLATE && !a.templateId) {
        throw new BadRequestException('templateId обязателен для type=template');
      }
      if (a.type === ImAttachmentType.AI_MESSAGE && (!a.chatId || !a.chatMessageId)) {
        throw new BadRequestException('chatId и chatMessageId обязательны для type=ai_message');
      }
    }

    await this.im.validateAttachments(userId, attachments);

    return true;
  }
}

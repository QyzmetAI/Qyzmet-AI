import { Injectable, Logger } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

import { PrismaService } from '../../db/prisma.service';

export interface UnreadCounterItem {
  conversationId: string;
  unread: number;
}

@Injectable()
export class ReadReceiptsService {
  private readonly logger = new Logger(ReadReceiptsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // Подсчёт непрочитанных по всем диалогам пользователя (SQL, безопасные параметры)
  async getUnreadCounters(userId: string): Promise<UnreadCounterItem[]> {
    const rows = await this.prisma.$queryRaw<Array<{ conversationId: string; unread: any }>>(
      Prisma.sql`
        SELECT c.id AS "conversationId",
               COUNT(m.id) FILTER (WHERE rr.id IS NULL) AS unread
        FROM im_conversations c
        JOIN im_memberships mb
          ON mb.conversation_id = c.id
         AND mb.user_id = ${userId}
         AND mb.deleted_at IS NULL
        LEFT JOIN im_messages m
          ON m.conversation_id = c.id
         AND m.deleted_at IS NULL
         AND m.sender_id <> ${userId}
        LEFT JOIN im_read_receipts rr
          ON rr.message_id = m.id
         AND rr.user_id = ${userId}
         AND rr.deleted_at IS NULL
        WHERE c.deleted_at IS NULL
        GROUP BY c.id
        ORDER BY c.updated_at DESC
      `,
    );

    // COUNT(*) из PostgreSQL может быть bigint → приводим к number
    return rows.map((r) => ({ conversationId: r.conversationId, unread: Number(r.unread ?? 0) }));
  }
}


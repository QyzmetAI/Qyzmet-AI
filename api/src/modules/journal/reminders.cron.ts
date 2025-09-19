import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../db/prisma.service';

// Короткие комментарии на русском

@Injectable()
export class RemindersCron implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RemindersCron.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    // Раз в минуту
    this.timer = setInterval(() => this.tick().catch((e) => this.logger.error('reminder.tick.fail', e.stack)), 60_000);
    this.logger.log('Reminders cron started');
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.logger.log('Reminders cron stopped');
  }

  private async tick(): Promise<void> {
    const now = new Date();
    const soon = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24ч

    // Просроченные и на 24ч вперёд
    const tasks = await this.prisma.task.findMany({
      where: {
        deletedAt: null,
        status: 'OPEN',
        dueDate: { not: null, lte: soon },
      },
      orderBy: { dueDate: 'asc' },
      take: 100,
    });

    for (const t of tasks) {
      // Анти-спам: если напоминали за последний час — пропускаем
      const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);
      const recent = await this.prisma.auditLog.findFirst({
        where: {
          action: 'task_due_reminder',
          entityType: 'task',
          entityId: t.id,
          createdAt: { gte: hourAgo },
        },
      });
      if (recent) continue;

      // Пишем в аудит (без ПД)
      const payload = {
        caseId: t.caseId,
        assigneeId: t.assigneeId,
        dueDate: t.dueDate?.toISOString() ?? null,
      } satisfies Record<string, unknown>;

      await this.prisma.auditLog.create({
        data: {
          actorId: null,
          action: 'task_due_reminder',
          entityType: 'task',
          entityId: t.id,
          data: payload as unknown as Prisma.InputJsonValue,
          ip: null,
        },
      });

      const due = t.dueDate ? t.dueDate.toISOString() : 'null';
      this.logger.warn(`task.reminder task=${t.id} case=${t.caseId} assignee=${t.assigneeId} due=${due}`);
    }
  }
}


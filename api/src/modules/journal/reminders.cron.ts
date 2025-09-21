import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../db/prisma.service';

// Короткие комментарии на русском

@Injectable()
export class RemindersCron implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RemindersCron.name);
  private timer: NodeJS.Timeout | null = null;
  private schemaMissing = false;
  private schemaMissingLogged = false;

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
    if (this.schemaMissing) {
      return;
    }

    const now = new Date();
    const soon = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24ч

    // Просроченные и на 24ч вперёд
    let tasks: Awaited<ReturnType<typeof this.prisma.task.findMany>>;
    try {
      tasks = await this.prisma.task.findMany({
        where: {
          deletedAt: null,
          status: 'OPEN',
          dueDate: { not: null, lte: soon },
        },
        orderBy: { dueDate: 'asc' },
        take: 100,
      });
    } catch (error) {
      if (this.handleSchemaMissing(error)) {
        return;
      }
      throw error;
    }

    for (const t of tasks) {
      // Анти-спам: если напоминали за последний час — пропускаем
      const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);
      let recent: Awaited<ReturnType<typeof this.prisma.auditLog.findFirst>>;
      try {
        recent = await this.prisma.auditLog.findFirst({
          where: {
            action: 'task_due_reminder',
            entityType: 'task',
            entityId: t.id,
            createdAt: { gte: hourAgo },
          },
        });
      } catch (error) {
        if (this.handleSchemaMissing(error)) {
          return;
        }
        throw error;
      }
      if (recent) continue;

      // Пишем в аудит (без ПД)
      const payload = {
        caseId: t.caseId,
        assigneeId: t.assigneeId,
        dueDate: t.dueDate?.toISOString() ?? null,
      } satisfies Record<string, unknown>;

      try {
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
      } catch (error) {
        if (this.handleSchemaMissing(error)) {
          return;
        }
        throw error;
      }

      const due = t.dueDate ? t.dueDate.toISOString() : 'null';
      this.logger.warn(`task.reminder task=${t.id} case=${t.caseId} assignee=${t.assigneeId} due=${due}`);
    }
  }

  private handleSchemaMissing(error: unknown): boolean {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2021') {
      this.schemaMissing = true;
      if (!this.schemaMissingLogged) {
        this.schemaMissingLogged = true;
        this.logger.warn('Reminders cron disabled: отсутствуют таблицы tasks/auditLog. Примените миграции и перезапустите API.');
      }
      return true;
    }

    return false;
  }
}

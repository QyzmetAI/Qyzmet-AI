import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ChatMessageRole, Prisma } from '@prisma/client';

import { PrismaService } from '../../db/prisma.service';

export interface AnalyticsSummaryQuery {
  from: Date;
  to: Date;
}

export interface PerEmployeeItem {
  userId: string;
  requests: number;
}

export interface AnalyticsSummaryResult {
  range: { from: string; to: string; days: number };
  totals: {
    requests: number;
    imConversations: number;
    imMessages: number;
    complaintsRateAvg: number; // 0..1
    messagesPerUserAvg: number;
  };
  perEmployee: PerEmployeeItem[];
}

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name); // короткие русские логи

  constructor(private readonly prisma: PrismaService) {}

  async getSummary(query: AnalyticsSummaryQuery): Promise<AnalyticsSummaryResult> {
    const started = process.hrtime.bigint();

    try {
      const { from, to } = this.normalizeRange(query.from, query.to);

      // Снимки аналитики (помесячно/поденно) — агрегаты
      const snapshots = await this.prisma.analyticsSnapshot.findMany({
        where: {
          deletedAt: null,
          date: {
            gte: new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate())),
            lte: new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate())),
          },
        },
        orderBy: { date: 'asc' },
      });

      const days = snapshots.length;

      const totals = snapshots.reduce(
        (acc, s) => {
          acc.requests += s.globalTotalRequests;
          acc.imConversations += s.imConversationsCount;
          acc.imMessages += s.imMessagesCount;
          acc.complaintsRateSum += Number(s.complaintsRate);
          acc.messagesPerUserSum += Number(s.messagesPerUser);
          return acc;
        },
        {
          requests: 0,
          imConversations: 0,
          imMessages: 0,
          complaintsRateSum: 0,
          messagesPerUserSum: 0,
        },
      );

      const complaintsRateAvg = days > 0 ? totals.complaintsRateSum / days : 0;
      const messagesPerUserAvg = days > 0 ? totals.messagesPerUserSum / days : 0;

      // Разбивка по сотрудникам — по количеству USER сообщений в чатах
      const perEmployee = await this.prisma.chatMessage.groupBy({
        by: ['authorId'],
        where: {
          deletedAt: null,
          role: ChatMessageRole.USER,
          createdAt: {
            gte: from,
            lte: to,
          },
        },
        _count: { _all: true },
      });

      const result: AnalyticsSummaryResult = {
        range: {
          from: from.toISOString(),
          to: to.toISOString(),
          days,
        },
        totals: {
          requests: totals.requests,
          imConversations: totals.imConversations,
          imMessages: totals.imMessages,
          complaintsRateAvg,
          messagesPerUserAvg,
        },
        perEmployee: perEmployee
          .filter((g) => g.authorId !== null)
          .map((g) => ({ userId: g.authorId as string, requests: g._count._all }))
          .sort((a, b) => b.requests - a.requests),
      };

      const durationMs = Number(process.hrtime.bigint() - started) / 1_000_000;
      this.logger.debug(`summary готов за ${durationMs.toFixed(1)} мс, days=${days}, totalReq=${result.totals.requests}`);

      return result;
    } catch (err) {
      const durationMs = Number(process.hrtime.bigint() - started) / 1_000_000;
      this.logger.warn(`summary ошибка за ${durationMs.toFixed(1)} мс`);
      throw err;
    }
  }

  private normalizeRange(from: Date, to: Date): { from: Date; to: Date } {
    if (!(from instanceof Date) || isNaN(from.getTime())) {
      throw new BadRequestException('Некорректный параметр from');
    }
    if (!(to instanceof Date) || isNaN(to.getTime())) {
      throw new BadRequestException('Некорректный параметр to');
    }
    if (from.getTime() > to.getTime()) {
      throw new BadRequestException('Период: from не может быть позднее to');
    }

    // Нормализуем до границ по времени (UTC)
    const normFrom = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate(), 0, 0, 0, 0));
    const normTo = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate(), 23, 59, 59, 999));
    return { from: normFrom, to: normTo };
  }
}


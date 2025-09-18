import { Injectable, Logger } from '@nestjs/common';

import type { QuotaSnapshot } from './quotas';

export interface LlmSuccessTelemetry {
  userId: string;
  chatId: string;
  templateId?: string | null;
  mentorMode: boolean;
  durationMs: number;
  promptTokens: number;
  answerTokens: number;
  citations: number;
  quota?: QuotaSnapshot;
}

export interface LlmFailureTelemetry {
  userId: string;
  chatId: string;
  templateId?: string | null;
  mentorMode: boolean;
  durationMs: number;
  reason: string;
}

@Injectable()
export class LlmTelemetryService {
  private readonly logger = new Logger(LlmTelemetryService.name);

  recordSuccess(payload: LlmSuccessTelemetry): void {
    const quotaInfo = payload.quota
      ? ` quotaMinute=${payload.quota.minuteCount}/${payload.quota.minuteLimit} quotaDaily=${payload.quota.dailyCount}/${payload.quota.dailyLimit}`
      : '';

    this.logger.debug(
      `ask.success user=${payload.userId} chat=${payload.chatId} durationMs=${payload.durationMs.toFixed(1)} promptTokens=${payload.promptTokens} answerTokens=${payload.answerTokens} citations=${payload.citations}${quotaInfo}`,
    );
  }

  recordFailure(payload: LlmFailureTelemetry): void {
    this.logger.warn(
      `ask.failure user=${payload.userId} chat=${payload.chatId} durationMs=${payload.durationMs.toFixed(1)} reason=${payload.reason}`,
    );
  }

  estimateTokens(text: string): number {
    const normalized = text.trim();
    if (!normalized) {
      return 1;
    }

    return Math.max(1, Math.ceil(normalized.length / 4));
  }
}

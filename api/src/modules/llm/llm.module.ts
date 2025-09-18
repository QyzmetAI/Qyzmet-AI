import { Module } from '@nestjs/common';

import { ChatsModule } from '../chats/chats.module';
import { TemplatesModule } from '../templates/templates.module';
import { AskController } from './ask.controller';
import { LlmClient } from './llm.client';
import { LlmQuotaService } from './quotas';
import { LlmTelemetryService } from './telemetry';

@Module({
  imports: [ChatsModule, TemplatesModule],
  controllers: [AskController],
  providers: [LlmClient, LlmQuotaService, LlmTelemetryService],
  exports: [LlmClient, LlmQuotaService, LlmTelemetryService],
})
export class LlmModule {}

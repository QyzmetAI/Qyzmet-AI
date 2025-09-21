import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
  Req,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Chat, ChatMessageRole } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { FastifyRequest } from 'fastify';

import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/jwt.strategy';
import { ChatsService, ReplaceCitationsInput } from '../chats/chats.service';
import { TemplatesService, TemplateView } from '../templates/templates.service';
import {
  LlmClient,
  LlmInferenceRequest,
  LlmInferenceResponse,
  LlmCitation,
} from './llm.client';
import { LlmQuotaService, QuotaSnapshot } from './quotas';
import { LlmTelemetryService } from './telemetry';
import { validateLlmResponseSchema, JsonSchemaValidationResult, LLM_RESPONSE_SCHEMA } from './validators/jsonSchema';
import { validateLanguage } from './validators/language';
import { findBannedPhrases } from './validators/banned';

const LANG_VALUES = ['ru', 'kz'] as const;
const MARKERS_ALLOWED = ['[SIGN]', '[STAMP]', '[ATTACH]', '[PAGEBREAK]', '[CIT:n]'];
const MAX_PROMPT_LENGTH = 8000;
const USER_MESSAGES_LIMIT = 10;

type SupportedLang = (typeof LANG_VALUES)[number];

class AskRequestDto {
  @IsUUID('4')
  chatId!: string;

  @IsOptional()
  @IsUUID('4')
  templateId?: string;

  @IsString()
  @MinLength(5)
  @MaxLength(MAX_PROMPT_LENGTH)
  prompt!: string;

  @IsString()
  @IsIn(LANG_VALUES)
  lang!: SupportedLang;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  mentorMode?: boolean;
}

interface AuthenticatedRequest extends FastifyRequest {
  user: AuthenticatedUser;
}

interface AskResponseDto {
  messageId: string;
  answer_markdown: string;
  citations: LlmCitation[];
}

@ApiTags('llm')
@ApiBearerAuth()
@Roles('employee', 'supervisor', 'admin')
@Controller({ path: 'llm', version: '1' })
export class AskController {
  private readonly logger = new Logger(AskController.name);

  constructor(
    private readonly chatsService: ChatsService,
    private readonly templatesService: TemplatesService,
    private readonly llmClient: LlmClient,
    private readonly quotaService: LlmQuotaService,
    private readonly telemetry: LlmTelemetryService,
  ) {}

  @Post('ask')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Выполнить запрос к модели и сохранить ответ' })
  async ask(@Body() dto: AskRequestDto, @Req() req: AuthenticatedRequest): Promise<AskResponseDto> {
    const user = req.user;
    const startedAt = process.hrtime.bigint();
    let quota: QuotaSnapshot | undefined;

    try {
      const chat = await this.ensureChatAccess(dto.chatId, user.userId);
      await this.ensureUserLimit(chat.id);

      quota = await this.quotaService.consume(user.userId);

      const template = dto.templateId ? await this.templatesService.getTemplateById(dto.templateId) : null;
      const templateSpec = template ? this.pickTemplateSpec(template, dto.lang) : null;
      const prompt = dto.prompt.trim();

      if (!prompt) {
        throw new BadRequestException('Пустой запрос к модели запрещён');
      }

      const requestPayload: LlmInferenceRequest = {
        prompt,
        lang: dto.lang,
        mentorMode: dto.mentorMode ?? false,
        markersAllowed: MARKERS_ALLOWED,
        responseSchema: LLM_RESPONSE_SCHEMA,
      };

      if (templateSpec) {
        const frontMatter = JSON.parse(JSON.stringify(templateSpec.frontMatter)) as Record<string, unknown>;
        requestPayload.templateSpec = {
          frontMatter,
          markdown: templateSpec.markdown,
        };

        if (templateSpec.frontMatter.maxLength && templateSpec.frontMatter.maxLength < MAX_PROMPT_LENGTH) {
          requestPayload.maxTokens = templateSpec.frontMatter.maxLength;
        }
      }

      let response: LlmInferenceResponse;
      let usedSimple = false;
      try {
        response = await this.inferWithSchemaRetry(requestPayload);
      } catch (error) {
        this.logger?.warn?.('Основной запрос к модели не удался, выполняем упрощённый режим', error as Error);
        const simple = await this.llmClient.inferSimple({ prompt, lang: dto.lang });
        response = {
          answer_markdown: simple.answer_markdown,
          citations: [],
        };
        usedSimple = true;
      }

      if (!usedSimple) {
        await this.ensureLanguage(response.answer_markdown, dto.lang);
        if (templateSpec) {
          this.ensureRequiredSections(response.answer_markdown, templateSpec.frontMatter.requiredSections ?? []);
          this.ensureMaxLength(response.answer_markdown, templateSpec.frontMatter.maxLength);
          this.ensureNoBannedPhrases(response.answer_markdown, templateSpec.frontMatter.bannedPhrases ?? []);
        }
      }

      const assistantMessage = await this.chatsService.createMessage({
        chatId: chat.id,
        role: ChatMessageRole.ASSISTANT,
        contentMarkdown: response.answer_markdown,
        meta: {
          source: 'llm',
          lang: dto.lang,
          templateId: dto.templateId ?? null,
          mentorMode: dto.mentorMode ?? false,
        },
      });

      const normalizedCitations = this.normalizeCitations(response.citations ?? []);
      await this.chatsService.replaceCitations({
        chatMessageId: assistantMessage.id,
        citations: normalizedCitations,
      });

      const durationMs = this.measureMs(startedAt);

      this.telemetry.recordSuccess({
        userId: user.userId,
        chatId: chat.id,
        templateId: dto.templateId ?? null,
        mentorMode: dto.mentorMode ?? false,
        durationMs,
        promptTokens: this.telemetry.estimateTokens(prompt),
        answerTokens: this.telemetry.estimateTokens(response.answer_markdown),
        citations: normalizedCitations.length,
        quota,
      });

      return {
        messageId: assistantMessage.id,
        answer_markdown: response.answer_markdown,
        citations: response.citations ?? [],
      };
    } catch (error) {
      const durationMs = this.measureMs(startedAt);
      this.telemetry.recordFailure({
        userId: user.userId,
        chatId: dto.chatId,
        templateId: dto.templateId ?? null,
        mentorMode: dto.mentorMode ?? false,
        durationMs,
        reason: error instanceof Error ? error.message : 'unknown',
      });
      throw error;
    }
  }

  private async ensureChatAccess(chatId: string, userId: string): Promise<Chat> {
    const chat = await this.chatsService.getChatById(chatId);

    if (chat.ownerId !== userId) {
      throw new ForbiddenException('Нет доступа к чату');
    }

    return chat;
  }

  private async ensureUserLimit(chatId: string): Promise<void> {
    const count = await this.chatsService.countUserMessages(chatId);
    if (count > USER_MESSAGES_LIMIT) {
      throw new BadRequestException({
        message: 'Превышен лимит сообщений в чате',
        errorCode: 'CHAT_MSG_LIMIT_REACHED',
      });
    }
  }

  private pickTemplateSpec(template: TemplateView, lang: SupportedLang) {
    return lang === 'ru' ? template.specs.ru : template.specs.kz;
  }

  private async inferWithSchemaRetry(payload: LlmInferenceRequest): Promise<LlmInferenceResponse> {
    const first = await this.llmClient.infer(payload);
    const firstValidation = validateLlmResponseSchema(first);

    if (firstValidation.ok && firstValidation.data) {
      return firstValidation.data;
    }

    const second = await this.llmClient.infer(payload);
    const secondValidation = validateLlmResponseSchema(second);

    if (secondValidation.ok && secondValidation.data) {
      return secondValidation.data;
    }

    this.handleInvalidResponse(secondValidation);
  }

  private async ensureLanguage(answer: string, expected: SupportedLang): Promise<void> {
    const result = await validateLanguage(answer, expected);
    if (!result.ok) {
      throw new UnprocessableEntityException({
        message: 'Ответ модели не соответствует выбранному языку',
        errorCode: 'LANGUAGE_MISMATCH',
        details: result,
      });
    }
  }

  private ensureRequiredSections(answer: string, sections: string[]): void {
    if (!sections || sections.length === 0) {
      return;
    }

    const lower = answer.toLowerCase();
    const missing = sections.filter((section) => !lower.includes(section.toLowerCase()));

    if (missing.length > 0) {
      throw new UnprocessableEntityException({
        message: 'Ответ модели не содержит обязательные разделы',
        errorCode: 'LLM_INVALID_RESPONSE',
        details: { missing },
      });
    }
  }

  private ensureMaxLength(answer: string, maxLength?: number | null): void {
    if (!maxLength) {
      return;
    }

    if (answer.length > maxLength) {
      throw new UnprocessableEntityException({
        message: 'Ответ модели превышает допустимую длину',
        errorCode: 'LLM_INVALID_RESPONSE',
        details: { maxLength },
      });
    }
  }

  private ensureNoBannedPhrases(answer: string, banned: string[]): void {
    if (!banned || banned.length === 0) {
      return;
    }

    const violations = findBannedPhrases(answer, { banned });
    if (violations.length > 0) {
      throw new UnprocessableEntityException({
        message: 'Ответ модели содержит запрещённые фразы',
        errorCode: 'LLM_INVALID_RESPONSE',
        details: { violations },
      });
    }
  }

  private normalizeCitations(items: LlmCitation[]): ReplaceCitationsInput['citations'] {
    return items.map((item) => {
      const pages = Array.isArray(item.pages) ? item.pages.slice(0, 2).filter((page) => Number.isInteger(page)) : [];
      const score = typeof item.score === 'number' && item.score >= 0 ? Math.min(item.score, 1) : 0;
      const effectiveFrom = item.effective_from ? new Date(item.effective_from) : null;

      return {
        docCode: item.doc_code.trim(),
        docName: item.doc_name.trim(),
        effectiveFrom: effectiveFrom && Number.isFinite(effectiveFrom.getTime()) ? effectiveFrom : null,
        articleNum: item.article_num?.trim() ?? null,
        articleTitle: item.article_title?.trim() ?? null,
        pages,
        score,
      };
    });
  }

  private handleInvalidResponse(result: JsonSchemaValidationResult): never {
    throw new UnprocessableEntityException({
      message: 'Ответ модели не соответствует JSON-схеме',
      errorCode: 'LLM_INVALID_RESPONSE',
      details: result.errors ?? [],
    });
  }

  private measureMs(started: bigint): number {
    const diff = process.hrtime.bigint() - started;
    return Number(diff) / 1_000_000;
  }
}

// E2E тесты для /v1/llm/ask: валид/невалид/репромпт/лимит
// коды и проверки — минимально необходимые. Комментарии краткие (RU).

import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

import { createLightApp, httpInject } from './test-utils';
// Мокаем тяжелые сервисы, чтобы не тянуть Prisma/Config
jest.mock('../src/modules/chats/chats.service', () => ({ ChatsService: class {} }));
jest.mock('../src/modules/templates/templates.service', () => ({ TemplatesService: class {} }));
jest.mock('../src/modules/llm/quotas', () => ({ LlmQuotaService: class {} }));
import { LlmClient } from '../src/modules/llm/llm.client';
import { ChatsService } from '../src/modules/chats/chats.service';
import { TemplatesService } from '../src/modules/templates/templates.service';
import { LlmQuotaService } from '../src/modules/llm/quotas';
import { LlmTelemetryService } from '../src/modules/llm/telemetry';
import { AskController } from '../src/modules/llm/ask.controller';

// Мокаем cld3-asm, как в unit-тестах, чтобы язык определялся стабильно
jest.mock('cld3-asm', () => {
  enum LC { UNKNOWN = 'UNKNOWN', RU = 'RU', RU_LATN = 'RU_LATN', KK = 'KK' }
  const identifier = {
    findLanguage: (text: string) => {
      const isKazakh = /[ӘәІіҢңҒғҮүҰұҚқҺһЁ]/.test(text);
      const isRussian = /[А-Яа-яЁё]/.test(text);
      if (isKazakh) return { language: LC.KK, probability: 0.92 } as any;
      if (isRussian) return { language: LC.RU, probability: 0.9 } as any;
      return { language: LC.UNKNOWN, probability: 0.1 } as any;
    },
  };
  return { loadModule: async () => ({ create: () => identifier }), LanguageCode: LC };
});

describe('E2E: POST /v1/llm/ask', () => {
  let app: INestApplication;
  let inject: ReturnType<typeof httpInject>;

  // Фейки сервисов
  let msgCount = 0;
  const CHAT_ID = '00000000-0000-4000-8000-000000000000';
  const fakeChats: Partial<ChatsService> = {
    async getChatById() {
      return { id: CHAT_ID, ownerId: 'test-user' } as any;
    },
    async countUserMessages() {
      return msgCount;
    },
    async createMessage(input: any) {
      return { id: randomUUID(), ...input } as any;
    },
    async replaceCitations() {
      return;
    },
  };

  const fakeTemplates: Partial<TemplatesService> = {
    async getTemplateById() {
      return null as any;
    },
  };

  const fakeQuota: Partial<LlmQuotaService> = {
    async consume() {
      return { remaining: 9, window: '1m' } as any;
    },
  };

  const fakeTelemetry: Partial<LlmTelemetryService> = {
    recordSuccess() {},
    recordFailure() {},
    estimateTokens(text: string) { return Math.ceil(text.length / 4); },
  } as any;

  afterEach(async () => {
    if (app) await app.close();
  });

  it('валидный запрос — 200 OK', async () => {
    // LLM: один валидный ответ
    inferImpl = async () => ({ answer_markdown: 'Ответ [CIT:1]', citations: [] } as any);

    app = await createLightApp({
      controllers: [AskController],
      providers: [
        LlmClient,
        { provide: ChatsService, useValue: fakeChats },
        { provide: TemplatesService, useValue: fakeTemplates },
        { provide: LlmQuotaService, useValue: fakeQuota },
        { provide: LlmTelemetryService, useValue: fakeTelemetry },
      ],
    });
    inject = httpInject(app);

    msgCount = 0;
    const res = await inject({
      method: 'POST',
      url: '/v1/llm/ask',
      payload: { chatId: CHAT_ID, prompt: 'Пример запроса', lang: 'ru' },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.messageId).toBeTruthy();
    expect(body.answer_markdown).toContain('Ответ');
    expect(Array.isArray(body.citations)).toBe(true);
  });

  it('невалидный JSON-схема (две попытки) — 422', async () => {
    // LLM: всегда возвращает невалид
    inferImpl = async () => ({ foo: 'bar' } as any);

    app = await createLightApp({
      controllers: [AskController],
      providers: [
        LlmClient,
        { provide: ChatsService, useValue: fakeChats },
        { provide: TemplatesService, useValue: fakeTemplates },
        { provide: LlmQuotaService, useValue: fakeQuota },
        { provide: LlmTelemetryService, useValue: fakeTelemetry },
      ],
    });
    inject = httpInject(app);

    msgCount = 0;
    const res = await inject({
      method: 'POST',
      url: '/v1/llm/ask',
      payload: { chatId: CHAT_ID, prompt: 'Запрос', lang: 'ru' },
    });

    expect(res.statusCode).toBe(422);
    const body = JSON.parse(res.body);
    expect(body.message).toBeDefined();
  });

  it('репромпт: сначала невалид, потом валид — 200', async () => {
    let calls = 0;
    inferImpl = async () => {
      calls += 1;
      if (calls === 1) return { bad: 'nope' } as any;
      return { answer_markdown: 'Ок', citations: [] } as any;
    };

    app = await createLightApp({
      controllers: [AskController],
      providers: [
        LlmClient,
        { provide: ChatsService, useValue: fakeChats },
        { provide: TemplatesService, useValue: fakeTemplates },
        { provide: LlmQuotaService, useValue: fakeQuota },
        { provide: LlmTelemetryService, useValue: fakeTelemetry },
      ],
    });
    inject = httpInject(app);

    msgCount = 0;
    const res = await inject({
      method: 'POST',
      url: '/v1/llm/ask',
      payload: { chatId: CHAT_ID, prompt: 'Повтори', lang: 'ru' },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.answer_markdown).toBe('Ок');
  });

  it('лимит сообщений > 10 — 400 с кодом', async () => {
    inferImpl = async () => ({ answer_markdown: 'Не важно', citations: [] } as any);

    app = await createLightApp({
      controllers: [AskController],
      providers: [
        LlmClient,
        { provide: ChatsService, useValue: fakeChats },
        { provide: TemplatesService, useValue: fakeTemplates },
        { provide: LlmQuotaService, useValue: fakeQuota },
        { provide: LlmTelemetryService, useValue: fakeTelemetry },
      ],
    });
    inject = httpInject(app);

    msgCount = 11;
    const res = await inject({
      method: 'POST',
      url: '/v1/llm/ask',
      payload: { chatId: CHAT_ID, prompt: 'Запрос', lang: 'ru' },
    });

    expect(res.statusCode).toBe(400);
    const body = JSON.parse(res.body);
    const code = body.errorCode ?? body?.message?.errorCode;
    expect(code).toBe('CHAT_MSG_LIMIT_REACHED');
  });
});
// Мокаем LlmClient модуль целиком с настраиваемым поведением
let inferImpl: (payload: any) => Promise<any> = async () => ({ answer_markdown: 'Ответ [CIT:1]', citations: [] });
jest.mock('../src/modules/llm/llm.client', () => {
  return {
    LlmClient: class {
      async infer(payload: any) {
        return inferImpl(payload);
      }
    },
  };
});

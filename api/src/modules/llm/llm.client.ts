import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

import { AppConfigService } from '../../config/config.module';
import { CircuitBreaker } from './circuitBreaker';

// Важно: таймаут до первого байта (а не TCP‑handshake). LLM может готовить ответ дольше 2 сек.
// Увеличиваем, чтобы не срабатывать преждевременно и не получать 503 на фронтенде.
const CONNECT_TIMEOUT_MS = 15_000;
const TOTAL_TIMEOUT_MS = 60_000;
// Сокращаем повтор, чтобы быстрее переходить к fallback и не уходить в таймауты UI
const MAX_RETRIES = 0;
const RETRY_BASE_DELAY_MS = 200;
const CIRCUIT_FAILURE_THRESHOLD = 5;
const CIRCUIT_HALF_OPEN_AFTER_MS = 30_000;

export interface LlmTemplateSpec {
  frontMatter?: Record<string, unknown>;
  markdown?: string;
}

export interface LlmInferenceRequest {
  prompt: string;
  lang: 'ru' | 'kz';
  templateSpec?: LlmTemplateSpec;
  mentorMode?: boolean;
  maxTokens?: number;
  temperature?: number;
  responseSchema?: Record<string, unknown>;
  markersAllowed?: string[];
}

export interface LlmCitation {
  doc_code: string;
  doc_name: string;
  effective_from?: string;
  article_num?: string;
  article_title?: string;
  pages?: number[];
  score?: number;
}

export interface LlmInferenceResponse {
  answer_markdown: string;
  citations: LlmCitation[];
}

export interface LlmSimpleRequest {
  prompt: string;
  lang: 'ru' | 'kz';
}

export interface LlmSimpleResponse {
  answer_markdown: string;
}

class LlmClientError extends Error {
  constructor(message: string, public readonly cause?: unknown) {
    super(message);
    this.name = new.target.name;
  }
}

export class LlmClientTimeoutError extends LlmClientError {
  constructor(public readonly stage: 'connect' | 'total') {
    super(stage === 'connect' ? 'Таймаут подключения к модели' : 'Таймаут ответа модели');
  }
}

export class LlmClientNetworkError extends LlmClientError {}

export class LlmClientResponseError extends LlmClientError {
  constructor(public readonly status: number, public readonly body: unknown) {
    super(`Модель вернула статус ${status}`);
  }
}

@Injectable()
export class LlmClient {
  private readonly logger = new Logger(LlmClient.name);
  private readonly circuitBreaker = new CircuitBreaker({
    failureThreshold: CIRCUIT_FAILURE_THRESHOLD,
    halfOpenAfterMs: CIRCUIT_HALF_OPEN_AFTER_MS,
  });
  // Отдельный предохранитель для упрощённого маршрута, чтобы не блокировать fallback,
  // когда основной маршрут несколько раз подряд упал
  private readonly simpleCircuitBreaker = new CircuitBreaker({
    failureThreshold: CIRCUIT_FAILURE_THRESHOLD,
    halfOpenAfterMs: CIRCUIT_HALF_OPEN_AFTER_MS,
  });
  private readonly inferUrl: string;
  private readonly inferSimpleUrl: string;

  constructor(private readonly config: AppConfigService) {
    this.inferUrl = new URL('/infer', this.config.llmBaseUrl).toString();
    this.inferSimpleUrl = new URL('/infer/simple', this.config.llmBaseUrl).toString();
  }

  async infer(payload: LlmInferenceRequest): Promise<LlmInferenceResponse> {
    if (!this.circuitBreaker.canRequest()) {
      this.logger.warn('Circuit breaker: модель недоступна, запрос пропущен');
      throw new ServiceUnavailableException('Модель временно недоступна');
    }

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const response = await this.performRequest(payload);
        this.circuitBreaker.recordSuccess();
        return response;
      } catch (error) {
        const retryable = this.isRetryable(error);

        if (!retryable) {
          this.circuitBreaker.recordSuccess();
          throw error;
        }

        this.circuitBreaker.recordFailure();

        if (attempt === MAX_RETRIES) {
          this.logger.error('Модель недоступна после повторов', error instanceof Error ? error.stack : undefined);
          throw this.toUnavailableError(error);
        }

        const delayMs = RETRY_BASE_DELAY_MS * 2 ** attempt;
        this.logger.warn(`Повтор запроса к модели через ${delayMs} мс (попытка ${attempt + 2})`);
        await this.delay(delayMs);
      }
    }

    throw new ServiceUnavailableException('Модель временно недоступна');
  }

  async inferSimple(payload: LlmSimpleRequest): Promise<LlmSimpleResponse> {
    if (!this.simpleCircuitBreaker.canRequest()) {
      this.logger.warn('Circuit breaker: модель недоступна (simple), запрос пропущен');
      throw new ServiceUnavailableException('Модель временно недоступна');
    }

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const response = await this.performSimpleRequest(payload);
        this.simpleCircuitBreaker.recordSuccess();
        return response;
      } catch (error) {
        const retryable = this.isRetryable(error);

        if (!retryable) {
          this.simpleCircuitBreaker.recordSuccess();
          throw error;
        }

        this.simpleCircuitBreaker.recordFailure();

        if (attempt === MAX_RETRIES) {
          this.logger.error('Модель недоступна после повторов (simple)', error instanceof Error ? error.stack : undefined);
          throw this.toUnavailableError(error);
        }

        const delayMs = RETRY_BASE_DELAY_MS * 2 ** attempt;
        this.logger.warn(`Повтор простого запроса к модели через ${delayMs} мс (попытка ${attempt + 2})`);
        await this.delay(delayMs);
      }
    }

    throw new ServiceUnavailableException('Модель временно недоступна');
  }

  private async performRequest(payload: LlmInferenceRequest): Promise<LlmInferenceResponse> {
    const controller = new AbortController();
    const connectTimer = CONNECT_TIMEOUT_MS > 0
      ? setTimeout(() => {
          if (!controller.signal.aborted) {
            controller.abort(new LlmClientTimeoutError('connect'));
          }
        }, CONNECT_TIMEOUT_MS)
      : null;
    const totalTimer = setTimeout(() => {
      if (!controller.signal.aborted) {
        controller.abort(new LlmClientTimeoutError('total'));
      }
    }, TOTAL_TIMEOUT_MS);

    try {
      const response = await fetch(this.inferUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify(this.buildPayload(payload)),
        signal: controller.signal,
      });

      if (connectTimer) clearTimeout(connectTimer);

      if (!response.ok) {
        const body = await this.readErrorBody(response);
        throw new LlmClientResponseError(response.status, body);
      }

      const data = (await response.json()) as LlmInferenceResponse;
      return data;
    } catch (error) {
      if (error instanceof LlmClientTimeoutError) {
        throw error;
      }

      if (error instanceof Error && error.name === 'AbortError') {
        const reason = (controller.signal as { reason?: unknown }).reason;
        if (reason instanceof LlmClientTimeoutError) {
          throw reason;
        }
        throw new LlmClientNetworkError('Запрос к модели был отменён', reason ?? error);
      }

      if (error instanceof LlmClientError) {
        throw error;
      }

      throw new LlmClientNetworkError('Ошибка запроса к модели', error);
    } finally {
      if (connectTimer) clearTimeout(connectTimer);
      clearTimeout(totalTimer);
    }
  }

  private async performSimpleRequest(payload: LlmSimpleRequest): Promise<LlmSimpleResponse> {
    const controller = new AbortController();
    const connectTimer = CONNECT_TIMEOUT_MS > 0
      ? setTimeout(() => {
          if (!controller.signal.aborted) {
            controller.abort(new LlmClientTimeoutError('connect'));
          }
        }, CONNECT_TIMEOUT_MS)
      : null;
    const totalTimer = setTimeout(() => {
      if (!controller.signal.aborted) {
        controller.abort(new LlmClientTimeoutError('total'));
      }
    }, TOTAL_TIMEOUT_MS);

    try {
      const response = await fetch(this.inferSimpleUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify(this.buildSimplePayload(payload)),
        signal: controller.signal,
      });

      if (connectTimer) clearTimeout(connectTimer);

      if (!response.ok) {
        const body = await this.readErrorBody(response);
        throw new LlmClientResponseError(response.status, body);
      }

      const data = (await response.json()) as LlmSimpleResponse;
      return data;
    } catch (error) {
      if (error instanceof LlmClientTimeoutError) {
        throw error;
      }

      if (error instanceof Error && error.name === 'AbortError') {
        const reason = (controller.signal as { reason?: unknown }).reason;
        if (reason instanceof LlmClientTimeoutError) {
          throw reason;
        }
        throw new LlmClientNetworkError('Простой запрос к модели был отменён', reason ?? error);
      }

      if (error instanceof LlmClientError) {
        throw error;
      }

      throw new LlmClientNetworkError('Ошибка простого запроса к модели', error);
    } finally {
      if (connectTimer) clearTimeout(connectTimer);
      clearTimeout(totalTimer);
    }
  }

  private buildPayload(payload: LlmInferenceRequest): Record<string, unknown> {
    const request: Record<string, unknown> = {
      prompt: payload.prompt,
      lang: payload.lang,
    };

    if (payload.templateSpec) {
      const spec: Record<string, unknown> = {};
      if (payload.templateSpec.frontMatter !== undefined) {
        spec.front_matter = payload.templateSpec.frontMatter;
      }
      if (payload.templateSpec.markdown !== undefined) {
        spec.markdown = payload.templateSpec.markdown;
      }
      if (Object.keys(spec).length > 0) {
        request.template_spec = spec;
      }
    }

    if (payload.mentorMode !== undefined) {
      request.mentor_mode = payload.mentorMode;
    }
    if (payload.maxTokens !== undefined) {
      request.max_tokens = payload.maxTokens;
    }
    if (payload.temperature !== undefined) {
      request.temperature = payload.temperature;
    }
    if (payload.responseSchema !== undefined) {
      request.response_schema = payload.responseSchema;
    }
    if (payload.markersAllowed !== undefined) {
      request.markers_allowed = payload.markersAllowed;
    }

    return request;
  }

  private buildSimplePayload(payload: LlmSimpleRequest): Record<string, unknown> {
    return {
      prompt: payload.prompt,
      lang: payload.lang,
    };
  }

  private async readErrorBody(response: globalThis.Response): Promise<unknown> {
    const raw = await response.text();
    if (!raw) {
      return null;
    }

    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }

  private isRetryable(error: unknown): boolean {
    if (error instanceof LlmClientTimeoutError) {
      return true;
    }

    if (error instanceof LlmClientNetworkError) {
      return true;
    }

    if (error instanceof LlmClientResponseError) {
      return error.status >= 500;
    }

    return false;
  }

  private toUnavailableError(error: unknown): ServiceUnavailableException {
    return new ServiceUnavailableException(
      error instanceof Error ? error.message : 'Модель временно недоступна',
    );
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }
}

import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';

import { ERROR_MESSAGES, REQUEST_ID_HEADER } from '../constants';

type HttpErrorPayload = {
  message?: string | string[];
  messageRu?: string;
  messageKk?: string;
  errorCode?: string;
};

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<FastifyReply>();
    const request = http.getRequest<FastifyRequest>();

    const status = exception instanceof HttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const localized = this.resolveLocalizedMessage(exception, status);

    if (!(exception instanceof HttpException)) {
      this.logger.error('Необработанная ошибка', (exception as Error)?.stack);
    }

    response.status(status).send({
      statusCode: status,
      path: request.url,
      timestamp: new Date().toISOString(),
      messageRu: localized.ru,
      messageKk: localized.kk,
      errorCode: localized.code,
      requestId: request.headers[REQUEST_ID_HEADER] ?? null,
    });
  }

  private resolveLocalizedMessage(exception: unknown, status: number) {
    const fallback = ERROR_MESSAGES[status] ?? ERROR_MESSAGES[HttpStatus.INTERNAL_SERVER_ERROR];

    if (exception instanceof HttpException) {
      const response = exception.getResponse() as HttpErrorPayload | string;
      if (typeof response === 'string') {
        return {
          ru: response,
          kk: fallback.kk,
          code: exception.name,
        };
      }

      const message = this.unwrapMessage(response.message);

      return {
        ru: response.messageRu ?? message ?? fallback.ru,
        kk: response.messageKk ?? message ?? fallback.kk,
        code: response.errorCode ?? exception.name,
      };
    }

    return {
      ru: fallback.ru,
      kk: fallback.kk,
      code: 'InternalServerError',
    };
  }

  private unwrapMessage(message?: string | string[]): string | undefined {
    if (!message) {
      return undefined;
    }

    if (Array.isArray(message)) {
      return message.join(', ');
    }

    return message;
  }
}

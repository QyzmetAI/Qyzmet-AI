import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { FastifyRequest } from 'fastify';
import { Observable, throwError } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';

import { REQUEST_ID_HEADER } from '../constants';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const httpContext = context.switchToHttp();
    const request = httpContext.getRequest<FastifyRequest>();
    const { method, url, headers } = request;
    const requestId = headers[REQUEST_ID_HEADER] ?? '-';
    const startedAt = Date.now();
    const safeMethod = method?.toUpperCase() ?? 'UNKNOWN';
    const safeUrl = typeof url === 'string' ? url : '-';

    return next.handle().pipe(
      tap(() => {
        const duration = Date.now() - startedAt;
        this.logger.log(`${safeMethod} ${safeUrl} ${duration}мс [${requestId}]`);
      }),
      catchError((error) => {
        const duration = Date.now() - startedAt;
        const status = error?.status ?? 500;
        this.logger.warn(`${safeMethod} ${safeUrl} -> ${status} ${duration}мс [${requestId}]`);
        return throwError(() => error);
      }),
    );
  }
}

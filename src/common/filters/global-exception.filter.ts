import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { AppException } from '../exceptions/app.exception';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const errorId = randomUUID();
    const isHttpException = exception instanceof HttpException;
    const statusCode = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const message = this.getMessage(exception);
    const errorCode = this.getErrorCode(exception, statusCode);
    const source = this.getSource(exception, request);

    this.logger.error(
      `[${errorId}] ${request.method} ${request.url} ${statusCode} ${message}`,
      exception instanceof Error ? exception.stack : JSON.stringify(exception),
    );

    response.status(statusCode).json({
      code: statusCode,
      message,
      error: {
        errorId,
        errorCode,
        source,
        path: request.url,
        method: request.method,
        timestamp: new Date().toISOString(),
      },
    });
  }

  private getMessage(exception: unknown): string {
    if (exception instanceof HttpException) {
      const payload = exception.getResponse();

      if (typeof payload === 'string') {
        return payload;
      }

      if (
        typeof payload === 'object' &&
        payload !== null &&
        'message' in payload
      ) {
        const msg = (payload as { message?: unknown }).message;
        if (Array.isArray(msg)) {
          return msg.join(', ');
        }
        if (typeof msg === 'string') {
          return msg;
        }
      }

      return exception.message;
    }

    if (exception instanceof Error) {
      return exception.message;
    }

    return 'Internal server error';
  }

  private getErrorCode(exception: unknown, statusCode: number): string {
    if (exception instanceof AppException) {
      return exception.errorCode;
    }

    return `HTTP_${statusCode}`;
  }

  private getSource(exception: unknown, request: Request): string {
    if (exception instanceof AppException) {
      return exception.source;
    }

    return `${request.method} ${request.url}`;
  }
}

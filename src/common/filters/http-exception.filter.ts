import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';

/**
 * Catches every exception thrown anywhere in the app (HttpException and
 * unexpected errors alike) and normalizes them into a single, predictable
 * JSON error shape:
 *
 * {
 *   "statusCode": 400,
 *   "path": "/bookings",
 *   "method": "POST",
 *   "timestamp": "2026-07-10T12:00:00.000Z",
 *   "message": "bookingDate cannot be in the past" | ["error1", "error2"],
 *   "error": "Bad Request"
 * }
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let error = 'Internal Server Error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();

      if (typeof res === 'string') {
        message = res;
        error = exception.name;
      } else if (typeof res === 'object' && res !== null) {
        const resObj = res as { message?: string | string[]; error?: string };
        message = resObj.message ?? exception.message;
        error = resObj.error ?? exception.name;
      }
    } else if (exception instanceof QueryFailedError) {
      // Catches DB-level issues (e.g. unique constraint violations) that
      // weren't already translated into an HttpException by a service.
      status = HttpStatus.CONFLICT;
      message = 'A database constraint was violated. Please check your input.';
      error = 'Conflict';
      this.logger.error(exception.message, exception.stack);
    } else if (exception instanceof Error) {
      message = exception.message;
      error = 'Internal Server Error';
      this.logger.error(exception.message, exception.stack);
    }

    response.status(status).json({
      statusCode: status,
      path: request.url,
      method: request.method,
      timestamp: new Date().toISOString(),
      message,
      error,
    });
  }
}

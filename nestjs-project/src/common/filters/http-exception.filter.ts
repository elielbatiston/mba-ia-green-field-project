import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ValidationException } from '../errors/validation.exception';
import { sendError } from './send-error';

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost): void {
    const statusCode = exception.getStatus();
    const response = exception.getResponse();
    const message =
      typeof response === 'string'
        ? response
        : ((response as { message?: string | string[] }).message ??
          exception.message);

    sendError(
      host,
      {
        statusCode,
        error:
          exception instanceof ValidationException
            ? 'VALIDATION_ERROR'
            : (HttpStatus[statusCode] ?? 'HTTP_ERROR'),
        message,
      },
      (exception as { headers?: Record<string, string> }).headers,
    );
  }
}

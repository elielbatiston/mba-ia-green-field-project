import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from '@nestjs/common';
import type { Response } from 'express';
import { httpErrorCode } from '../errors/error-codes.constants';
import { ValidationException } from '../errors/validation.exception';
import { ErrorBody, sendError } from './error-response';

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter<HttpException> {
  catch(exception: HttpException, host: ArgumentsHost): void {
    const { headers } = exception as { headers?: Record<string, string> };
    sendError(
      host.switchToHttp().getResponse<Response>(),
      this.toBody(exception),
      headers,
    );
  }

  private toBody(exception: HttpException): ErrorBody {
    if (exception instanceof ValidationException) {
      return exception.getResponse() as ErrorBody;
    }
    const statusCode = exception.getStatus();
    return {
      statusCode,
      error: httpErrorCode(statusCode),
      message: exception.message,
    };
  }
}

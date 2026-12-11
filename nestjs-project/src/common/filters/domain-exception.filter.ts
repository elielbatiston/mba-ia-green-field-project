import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import { DomainException } from '../errors/domain.exception';
import { sendError } from './error-response';

@Catch(DomainException)
export class DomainExceptionFilter implements ExceptionFilter<DomainException> {
  catch(exception: DomainException, host: ArgumentsHost): void {
    sendError(
      host.switchToHttp().getResponse<Response>(),
      {
        statusCode: exception.httpStatus,
        error: exception.code,
        message: exception.message,
      },
      exception.headers,
    );
  }
}

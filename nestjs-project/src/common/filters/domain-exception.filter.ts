import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import { DomainException } from '../errors/domain.exception';
import { sendError } from './send-error';

@Catch(DomainException)
export class DomainExceptionFilter implements ExceptionFilter {
  catch(exception: DomainException, host: ArgumentsHost): void {
    sendError(
      host,
      {
        statusCode: exception.httpStatus,
        error: exception.code,
        message: exception.message,
      },
      exception.headers,
    );
  }
}

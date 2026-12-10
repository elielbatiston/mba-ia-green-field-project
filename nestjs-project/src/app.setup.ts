import {
  INestApplication,
  ValidationError,
  ValidationPipe,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { ValidationException } from './common/errors/validation.exception';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { DomainExceptionFilter } from './common/filters/domain-exception.filter';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

function toMessages(errors: ValidationError[], parent = ''): string[] {
  return errors.flatMap((error) => [
    ...Object.values(error.constraints ?? {}).map((m) => `${parent}${m}`),
    ...toMessages(error.children ?? [], `${parent}${error.property}.`),
  ]);
}

/**
 * The only place for global HTTP setup: shared by `main.ts` and the E2E tests.
 */
export function configureApp(app: INestApplication): void {
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) => new ValidationException(toMessages(errors)),
    }),
  );
  // Nest matches global filters in reverse order: the catch-all comes first so
  // that the type-specific filters win.
  app.useGlobalFilters(
    new AllExceptionsFilter(app.get(HttpAdapterHost)),
    new HttpExceptionFilter(),
    new DomainExceptionFilter(),
  );
}

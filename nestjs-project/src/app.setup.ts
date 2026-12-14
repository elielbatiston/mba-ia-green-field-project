import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { ValidationException } from './common/errors/validation.exception';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { DomainExceptionFilter } from './common/filters/domain-exception.filter';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { buildOpenApiDocument } from './common/openapi/openapi';
import appConfig from './config/app.config';

/** Global HTTP setup shared by main.ts and the e2e tests. */
export function configureApp(app: INestApplication): void {
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) => new ValidationException(errors),
    }),
  );
  // Nest evaluates global filters in reverse order, so the catch-all goes first.
  app.useGlobalFilters(
    new AllExceptionsFilter(app.get(HttpAdapterHost)),
    new HttpExceptionFilter(),
    new DomainExceptionFilter(),
  );

  const config = app.get<ConfigType<typeof appConfig>>(appConfig.KEY);
  if (config.nodeEnv !== 'production') {
    // Serves the UI at /docs and the document at /docs-json.
    SwaggerModule.setup('docs', app, () => buildOpenApiDocument(app));
  }
}

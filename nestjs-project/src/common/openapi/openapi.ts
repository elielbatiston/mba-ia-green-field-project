import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import {
  REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_SECURITY,
} from '../../auth/auth.constants';
import { ApiErrorEnvelope } from './api-error-envelope.dto';

export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const options = new DocumentBuilder()
    .setTitle('StreamTube API')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'access-token',
    )
    .addCookieAuth(
      REFRESH_COOKIE_NAME,
      { type: 'apiKey' },
      REFRESH_COOKIE_SECURITY,
    )
    .build();

  return SwaggerModule.createDocument(app, options, {
    extraModels: [ApiErrorEnvelope],
  });
}

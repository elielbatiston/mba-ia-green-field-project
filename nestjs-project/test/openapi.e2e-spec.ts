import { INestApplication } from '@nestjs/common';
import type { OpenAPIObject, ResponseObject } from '@nestjs/swagger';
import { readFileSync } from 'fs';
import { join } from 'path';
import request from 'supertest';
import { App } from 'supertest/types';
import appConfig from '../src/config/app.config';
import { createE2eApp } from './utils/create-e2e-app';

type OperationObject = NonNullable<OpenAPIObject['paths'][string]['get']>;

/**
 * Authorization Matrix with the responses of the API Contracts: the success
 * status and the error codes of each 4xx status.
 */
const ENDPOINTS: ['get' | 'post', string, string, Record<string, string[]>][] =
  [
    [
      'post',
      '/auth/register',
      '201',
      {
        400: ['VALIDATION_ERROR'],
        409: ['EMAIL_ALREADY_EXISTS', 'CHANNEL_HANDLE_UNAVAILABLE'],
        429: ['TOO_MANY_REQUESTS'],
      },
    ],
    [
      'post',
      '/auth/confirm-email',
      '204',
      {
        400: ['VALIDATION_ERROR', 'INVALID_OR_EXPIRED_TOKEN'],
        429: ['TOO_MANY_REQUESTS'],
      },
    ],
    [
      'post',
      '/auth/resend-confirmation',
      '204',
      { 400: ['VALIDATION_ERROR'], 429: ['TOO_MANY_REQUESTS'] },
    ],
    [
      'post',
      '/auth/login',
      '200',
      {
        400: ['VALIDATION_ERROR'],
        401: ['INVALID_CREDENTIALS'],
        403: ['EMAIL_NOT_CONFIRMED'],
        429: ['TOO_MANY_REQUESTS'],
      },
    ],
    [
      'post',
      '/auth/refresh',
      '200',
      {
        401: ['INVALID_REFRESH_TOKEN', 'TOKEN_REUSE_DETECTED'],
        429: ['TOO_MANY_REQUESTS'],
      },
    ],
    [
      'post',
      '/auth/logout',
      '204',
      { 401: ['INVALID_ACCESS_TOKEN'], 429: ['TOO_MANY_REQUESTS'] },
    ],
    [
      'post',
      '/auth/forgot-password',
      '204',
      { 400: ['VALIDATION_ERROR'], 429: ['TOO_MANY_REQUESTS'] },
    ],
    [
      'post',
      '/auth/reset-password',
      '204',
      {
        400: ['VALIDATION_ERROR', 'INVALID_OR_EXPIRED_TOKEN'],
        429: ['TOO_MANY_REQUESTS'],
      },
    ],
    ['get', '/users/me', '200', { 401: ['INVALID_ACCESS_TOKEN'] }],
  ];

describe('OpenAPI (e2e)', () => {
  let app: INestApplication<App>;

  describe('outside production', () => {
    let document: OpenAPIObject;

    beforeAll(async () => {
      app = await createE2eApp();
      const res = await request(app.getHttpServer())
        .get('/docs-json')
        .expect(200);
      document = res.body as OpenAPIObject;
    });

    afterAll(async () => {
      await app.close();
    });

    it('serves the Swagger UI at /docs', async () => {
      const res = await request(app.getHttpServer())
        .get('/docs')
        .expect(200)
        .expect('Content-Type', /text\/html/);

      expect(res.text).toContain('swagger-ui');
    });

    it('lists the existing endpoints', () => {
      expect(document.paths['/']?.get).toBeDefined();
      expect(document.paths['/health']?.get?.responses).toHaveProperty('200');
      expect(document.paths['/health']?.get?.responses).toHaveProperty('503');
    });

    it.each(ENDPOINTS)(
      'documents %s %s with its statuses',
      (method, path, successStatus, codesByStatus) => {
        const responses = document.paths[path]?.[method]?.responses ?? {};

        expect(Object.keys(responses).sort()).toEqual([
          successStatus,
          ...Object.keys(codesByStatus),
        ]);
      },
    );

    it.each(ENDPOINTS)(
      'documents %s %s with the error codes of each status',
      (method, path, _successStatus, codesByStatus) => {
        const responses = document.paths[path]?.[method]?.responses ?? {};
        const schemas = Object.fromEntries(
          Object.entries(responses)
            .filter(([status]) => status.startsWith('4'))
            .map(([status, response]) => [
              status,
              (response as ResponseObject).content?.['application/json'].schema,
            ]),
        );

        expect(schemas).toEqual(
          Object.fromEntries(
            Object.entries(codesByStatus).map(([status, codes]) => [
              status,
              {
                allOf: [
                  { $ref: '#/components/schemas/ApiErrorEnvelope' },
                  { properties: { error: { type: 'string', enum: codes } } },
                ],
              },
            ]),
          ),
        );
      },
    );

    it('requires the access token only on logout and /users/me', () => {
      const secured = Object.entries(document.paths).flatMap(([path, item]) =>
        Object.values(item as Record<string, OperationObject>)
          .filter((operation) => operation.security)
          .map((operation) => [path, operation.security]),
      );
      const bearer = [{ 'access-token': [] }];

      expect(secured.sort()).toEqual([
        ['/auth/logout', bearer],
        ['/users/me', bearer],
      ]);
    });

    it('requires at least 8 characters for the register password', () => {
      expect(document.components?.schemas?.RegisterDto).toMatchObject({
        properties: { password: { minLength: 8 } },
      });
    });

    it('matches the committed openapi.json (npm run openapi:export)', () => {
      const exported: unknown = JSON.parse(
        readFileSync(join(__dirname, '../openapi.json'), 'utf8'),
      );

      expect(exported).toEqual(document);
    });

    it('declares the access-token bearer scheme', () => {
      expect(
        document.components?.securitySchemes?.['access-token'],
      ).toMatchObject({ type: 'http', scheme: 'bearer' });
    });

    it('includes the shared error envelope schema', () => {
      expect(document.components?.schemas).toHaveProperty('ApiErrorEnvelope');
    });
  });

  describe('in production', () => {
    beforeAll(async () => {
      app = await createE2eApp((builder) =>
        builder
          .overrideProvider(appConfig.KEY)
          .useValue({ ...appConfig(), nodeEnv: 'production' }),
      );
    });

    afterAll(async () => {
      await app.close();
    });

    it.each(['/docs', '/docs-json'])('returns 404 for %s', async (path) => {
      const res = await request(app.getHttpServer()).get(path).expect(404);

      expect(res.body).toMatchObject({ statusCode: 404, error: 'NOT_FOUND' });
    });
  });
});

import { INestApplication } from '@nestjs/common';
import { OpenAPIObject } from '@nestjs/swagger';
import request from 'supertest';
import { App } from 'supertest/types';
import appConfig from '../src/config/app.config';
import { createE2eApp } from './utils/create-e2e-app';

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

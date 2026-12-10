import { INestApplication } from '@nestjs/common';
import { ThrottlerStorage, ThrottlerStorageService } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types';
import throttleConfig from '../src/auth/throttle.config';
import { errorCodeOf } from './utils/auth-flows';
import { createE2eApp } from './utils/create-e2e-app';
import { cleanDatabase } from './utils/db-cleanup';

describe('Auth rate limiting (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    // The production defaults; .env.test raises them for the other suites.
    app = await createE2eApp((builder) =>
      builder
        .overrideProvider(throttleConfig.KEY)
        .useValue({ ttlMs: 60000, limit: 10, strictLimit: 5 }),
    );
  });

  beforeEach(async () => {
    app.get<ThrottlerStorageService>(ThrottlerStorage).storage.clear();
    await cleanDatabase(app);
  });

  afterAll(async () => {
    await app.close();
  });

  const post = (path: string, body: object = {}) =>
    request(app.getHttpServer()).post(path).send(body);

  it.each([
    '/auth/login',
    '/auth/forgot-password',
    '/auth/resend-confirmation',
  ])('should block the 6th request to %s', async (path) => {
    // An empty body fails validation, which runs after the guard has counted.
    for (let attempt = 1; attempt <= 5; attempt++) {
      await post(path).expect(400);
    }

    const response = await post(path).expect(429);

    expect(response.body).toEqual({
      statusCode: 429,
      error: 'TOO_MANY_REQUESTS',
      message: expect.any(String) as string,
    });
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('should block the 11th register, past the 6th', async () => {
    for (let attempt = 1; attempt <= 10; attempt++) {
      await post('/auth/register').expect(400);
    }

    const response = await post('/auth/register').expect(429);

    expect(errorCodeOf(response)).toBe('TOO_MANY_REQUESTS');
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
  });

  it.each([
    ['/health', 200],
    ['/users/me', 401],
  ])('should never throttle %s', async (path, status) => {
    for (let attempt = 1; attempt <= 11; attempt++) {
      await request(app.getHttpServer()).get(path).expect(status);
    }
  });
});

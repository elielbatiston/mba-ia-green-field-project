import { INestApplication } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import type { ThrottlerStorageService } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types';
import { AccessTokenService } from '../src/auth/jwt/access-token.service';
import throttleConfig from '../src/auth/throttle.config';
import { createE2eApp } from './utils/create-e2e-app';
import { cleanDatabase } from './utils/db-cleanup';

/** The production defaults; `.env.test` raises them for the other suites. */
const LIMITS = { ttlMs: 60000, limit: 10, strictLimit: 5 };

describe('Auth rate limiting (e2e)', () => {
  let app: INestApplication<App>;

  const password = 'correct-horse-battery';
  const register = (email: string) =>
    request(app.getHttpServer())
      .post('/auth/register')
      .send({ email, password });

  beforeAll(async () => {
    app = await createE2eApp((builder) =>
      builder.overrideProvider(throttleConfig.KEY).useValue(LIMITS),
    );
  });

  beforeEach(async () => {
    // The library's shutdown hook is what empties both of its in-memory maps.
    app.get<ThrottlerStorageService>(ThrottlerStorage).onApplicationShutdown();
    await cleanDatabase(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it.each([
    {
      path: '/auth/login',
      body: { email: 'nobody@example.com', password },
      status: 401,
    },
    {
      path: '/auth/forgot-password',
      body: { email: 'nobody@example.com' },
      status: 204,
    },
    {
      path: '/auth/resend-confirmation',
      body: { email: 'nobody@example.com' },
      status: 204,
    },
  ])(
    'should block the 6th request to $path with a standard Retry-After',
    async ({ path, body, status }) => {
      const post = () => request(app.getHttpServer()).post(path).send(body);
      for (let attempt = 0; attempt < LIMITS.strictLimit; attempt++) {
        await post().expect(status);
      }

      const response = await post().expect(429);

      expect(response.body).toEqual({
        statusCode: 429,
        error: 'TOO_MANY_REQUESTS',
        message: expect.any(String) as string,
      });
      expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
    },
  );

  it('should block the 11th registration, but not the 6th', async () => {
    for (let attempt = 1; attempt <= LIMITS.limit; attempt++) {
      await register(`user${attempt}@example.com`).expect(201);
    }

    const response = await register('user11@example.com').expect(429);

    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('should not throttle routes outside /auth', async () => {
    const response = await register('reader@example.com').expect(201);
    const { id } = response.body as { id: string };
    const token = await app.get(AccessTokenService).sign(id);

    for (let attempt = 0; attempt <= LIMITS.limit; attempt++) {
      await request(app.getHttpServer()).get('/health').expect(200);
      await request(app.getHttpServer())
        .get('/users/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    }
  });
});

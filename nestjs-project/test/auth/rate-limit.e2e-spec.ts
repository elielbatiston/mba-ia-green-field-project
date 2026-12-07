import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, TestApp } from '../support/test-app';
import { login, register, VALID_PASSWORD } from '../support/auth-helpers';

describe('limites de requisição (rate limit)', () => {
  let ctx: TestApp;
  let app: INestApplication;

  beforeEach(async () => {
    // Cada teste sobe uma app nova, com contadores zerados.
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterEach(async () => {
    await app.close();
  });

  it('bloqueia com 429 após 10 tentativas de login por minuto', async () => {
    await register(app, 'ana@example.com');

    for (let i = 0; i < 10; i++) {
      expect(
        (await login(app, 'ana@example.com', 'SenhaErrada999')).status,
      ).toBe(401);
    }
    const blocked = await login(app, 'ana@example.com', VALID_PASSWORD);

    expect(blocked.status).toBe(429);
  });

  it('bloqueia com 429 após 5 cadastros por minuto', async () => {
    for (let i = 0; i < 5; i++) {
      expect((await register(app, `user${i}@example.com`)).status).toBe(201);
    }

    expect((await register(app, 'extra@example.com')).status).toBe(429);
  });

  it('bloqueia com 429 após 5 pedidos de recuperação de senha por minuto', async () => {
    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer())
        .post('/api/auth/forgot-password')
        .send({ email: 'x@example.com' });
    }

    const blocked = await request(app.getHttpServer())
      .post('/api/auth/forgot-password')
      .send({ email: 'x@example.com' });

    expect(blocked.status).toBe(429);
  });
});

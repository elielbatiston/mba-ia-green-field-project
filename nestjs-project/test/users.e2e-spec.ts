import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { JwtAuthModule } from '../src/auth/jwt/jwt-auth.module';
import { User } from '../src/users/user.entity';
import { confirmUser } from './utils/confirm-user';
import { createE2eApp } from './utils/create-e2e-app';
import { cleanDatabase } from './utils/db-cleanup';
import { cookieOf } from './utils/response-cookie';

describe('Users (e2e)', () => {
  let app: INestApplication<App>;
  let userId: string;

  const email = 'ana@mail.com';
  const password = '12345678';
  const invalidToken = 'Bearer error="invalid_token"';

  const users = () => app.get(DataSource).getRepository(User);

  const post = (path: string) =>
    request(app.getHttpServer()).post(`/auth/${path}`);

  const me = (token?: string) => {
    const req = request(app.getHttpServer()).get('/users/me');
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  const login = async () => {
    const res = await post('login').send({ email, password }).expect(200);
    const { accessToken } = res.body as { accessToken: string };
    return { accessToken, refreshToken: cookieOf(res).split('=')[1] };
  };

  const expectRejected = async (
    token: string | undefined,
    challenge: string,
  ) => {
    const res = await me(token).expect(401);

    expect(res.body).toMatchObject({ error: 'INVALID_ACCESS_TOKEN' });
    expect(res.headers['www-authenticate']).toBe(challenge);
  };

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await cleanDatabase(app);
    const res = await post('register').send({ email, password }).expect(201);
    userId = (res.body as { id: string }).id;
    await confirmUser(app, email);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /users/me', () => {
    it('returns the profile with the channel and no password hash', async () => {
      const { accessToken } = await login();

      const res = await me(accessToken).expect(200);

      expect(res.body).toEqual({
        id: userId,
        email,
        emailConfirmedAt: expect.any(String) as string,
        createdAt: expect.any(String) as string,
        channel: {
          id: expect.any(String) as string,
          handle: 'ana',
          name: 'ana',
          description: null,
        },
      });
      expect(res.headers['cache-control']).toBe('no-store');
    });

    it('returns 401 without a token', async () => {
      await expectRejected(undefined, 'Bearer');
    });

    it('returns 401 with an expired token', async () => {
      const expired = await app
        .select(JwtAuthModule)
        .get(JwtService)
        .signAsync({ sub: userId, typ: 'access' }, { expiresIn: -10 });

      await expectRejected(expired, invalidToken);
    });

    it('returns 401 with the refresh token used as bearer', async () => {
      const { refreshToken } = await login();

      await expectRejected(refreshToken, invalidToken);
    });

    it('returns 401 after the user is deleted', async () => {
      const { accessToken } = await login();
      await users().delete({ id: userId });

      await expectRejected(accessToken, invalidToken);
    });
  });
});

import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import {
  accessTokenOf,
  cookieOf,
  errorCodeOf,
  login,
  registerConfirmed,
} from './utils/auth-flows';
import { createE2eApp } from './utils/create-e2e-app';
import { cleanDatabase } from './utils/db-cleanup';
import { clearMailbox } from './utils/mailpit';

const INVALID_TOKEN = 'Bearer error="invalid_token"';

describe('GET /users/me (e2e)', () => {
  let app: INestApplication<App>;

  const me = (token?: string) => {
    const req = request(app.getHttpServer()).get('/users/me');
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  const loggedIn = async () => {
    await registerConfirmed(app);
    return login(app).expect(200);
  };

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await cleanDatabase(app);
    await clearMailbox();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns the authenticated user and channel', async () => {
    const session = await loggedIn();

    const res = await me(accessTokenOf(session)).expect(200);

    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({
      id: expect.any(String) as string,
      email: 'ana@mail.com',
      emailConfirmedAt: expect.any(String) as string,
      createdAt: expect.any(String) as string,
      channel: {
        id: expect.any(String) as string,
        handle: 'ana',
        name: 'ana',
        description: null,
      },
    });
  });

  it('rejects a request without a token', async () => {
    const res = await me().expect(401);

    expect(errorCodeOf(res)).toBe('INVALID_ACCESS_TOKEN');
    expect(res.headers['www-authenticate']).toBe('Bearer');
  });

  it('rejects an expired token', async () => {
    const expired = await app
      .get(JwtService, { strict: false })
      .signAsync({ sub: 'any', typ: 'access' }, { expiresIn: -10 });

    const res = await me(expired).expect(401);

    expect(res.headers['www-authenticate']).toBe(INVALID_TOKEN);
  });

  it('rejects the refresh JWT used as a bearer token', async () => {
    const session = await loggedIn();
    const refreshToken = cookieOf(session).split('=')[1];

    const res = await me(refreshToken).expect(401);

    expect(errorCodeOf(res)).toBe('INVALID_ACCESS_TOKEN');
    expect(res.headers['www-authenticate']).toBe(INVALID_TOKEN);
  });

  it('rejects the token of a deleted user', async () => {
    const session = await loggedIn();
    await app.get(DataSource).query('DELETE FROM users');

    const res = await me(accessTokenOf(session)).expect(401);

    expect(errorCodeOf(res)).toBe('INVALID_ACCESS_TOKEN');
    expect(res.headers['www-authenticate']).toBe(INVALID_TOKEN);
  });
});

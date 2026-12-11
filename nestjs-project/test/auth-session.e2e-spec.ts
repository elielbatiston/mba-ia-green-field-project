import { INestApplication } from '@nestjs/common';
import request, { Response } from 'supertest';
import { App } from 'supertest/types';
import { DataSource, IsNull } from 'typeorm';
import { RefreshToken } from '../src/auth/entities/refresh-token.entity';
import { User } from '../src/users/user.entity';
import { createE2eApp } from './utils/create-e2e-app';
import { cleanDatabase } from './utils/db-cleanup';
import { leaveGraceWindow } from './utils/leave-grace-window';

describe('Sessions (e2e)', () => {
  let app: INestApplication<App>;

  const email = 'ana@mail.com';
  const password = '12345678';

  const post = (path: string) =>
    request(app.getHttpServer()).post(`/auth/${path}`);

  const register = () => post('register').send({ email, password }).expect(201);

  const confirm = () =>
    app
      .get(DataSource)
      .getRepository(User)
      .update({ email }, { emailConfirmedAt: new Date() });

  const login = (body: object = { email, password }) =>
    post('login').send(body);

  const refresh = (cookie: string) => post('refresh').set('Cookie', cookie);

  const setCookie = (res: Response): string => {
    const [header] = res.get('Set-Cookie') ?? [];
    return header;
  };

  /** The `name=value` pair a browser would send back. */
  const cookieOf = (res: Response): string => setCookie(res).split(';')[0];

  const activeTokens = () =>
    app
      .get(DataSource)
      .getRepository(RefreshToken)
      .countBy({ revokedAt: IsNull() });

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await cleanDatabase(app);
    await register();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /auth/login', () => {
    it('returns an access token and sets the refresh cookie', async () => {
      await confirm();

      const res = await login({ email: ' Ana@Mail.com', password }).expect(200);

      expect(res.body).toEqual({
        accessToken: expect.any(String) as string,
        tokenType: 'Bearer',
        expiresIn: 900,
      });
      expect(res.headers['cache-control']).toBe('no-store');
      const header = setCookie(res);
      expect(header).toMatch(/^refresh_token=[\w-]+\.[\w-]+\.[\w-]+;/);
      expect(header).toContain('Max-Age=604800;');
      expect(header).toContain('Path=/auth;');
      expect(header).toContain('HttpOnly');
      expect(header).toContain('SameSite=Strict');
      expect(header).not.toContain('Secure');
    });

    it('answers an unknown email and a wrong password alike', async () => {
      await confirm();

      const unknown = await login({
        email: 'nobody@mail.com',
        password,
      }).expect(401);
      const wrong = await login({ email, password: 'wrong-one' }).expect(401);

      expect(unknown.body).toEqual({
        statusCode: 401,
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      });
      expect(wrong.body).toEqual(unknown.body);
      for (const res of [unknown, wrong]) {
        expect(res.headers['www-authenticate']).toBe('Bearer');
        expect(res.get('Set-Cookie')).toBeUndefined();
      }
    });

    it('returns 403 to an unconfirmed user only with the right password', async () => {
      const right = await login().expect(403);
      const wrong = await login({ email, password: 'wrong-one' }).expect(401);

      expect(right.body).toMatchObject({ error: 'EMAIL_NOT_CONFIRMED' });
      expect(wrong.body).toMatchObject({ error: 'INVALID_CREDENTIALS' });
    });

    it('returns 400 VALIDATION_ERROR on an invalid body', async () => {
      const res = await login({ email, password: '' }).expect(400);

      expect(res.body).toMatchObject({ error: 'VALIDATION_ERROR' });
    });
  });

  describe('POST /auth/refresh', () => {
    beforeEach(async () => {
      await confirm();
    });

    it('rotates the cookie and returns a new access token', async () => {
      const first = await login().expect(200);

      const res = await refresh(cookieOf(first)).expect(200);

      const before = first.body as { accessToken: string };
      const after = res.body as { accessToken: string };
      expect(after.accessToken).not.toBe(before.accessToken);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(cookieOf(res)).not.toBe(cookieOf(first));
      expect(setCookie(res)).toContain('Path=/auth;');
    });

    it('repeats the successor within the grace window', async () => {
      const used = cookieOf(await login().expect(200));
      const successor = cookieOf(await refresh(used).expect(200));

      const res = await refresh(used).expect(200);

      expect(cookieOf(res)).toBe(successor);
    });

    it('revokes the session on reuse after the grace window', async () => {
      const used = cookieOf(await login().expect(200));
      const successor = cookieOf(await refresh(used).expect(200));
      await leaveGraceWindow(app.get(DataSource));

      const reused = await refresh(used).expect(401);
      const newer = await refresh(successor).expect(401);

      expect(reused.body).toMatchObject({ error: 'TOKEN_REUSE_DETECTED' });
      expect(reused.headers['www-authenticate']).toBe('Bearer');
      expect(newer.body).toMatchObject({ error: 'INVALID_REFRESH_TOKEN' });
    });

    it('returns 401 without the cookie', async () => {
      const res = await post('refresh').expect(401);

      expect(res.body).toMatchObject({ error: 'INVALID_REFRESH_TOKEN' });
      expect(res.headers['www-authenticate']).toBe('Bearer');
    });
  });

  describe('POST /auth/logout', () => {
    beforeEach(async () => {
      await confirm();
    });

    it('returns 401 without an access token', async () => {
      const res = await post('logout').expect(401);

      expect(res.body).toMatchObject({ error: 'INVALID_ACCESS_TOKEN' });
      expect(res.headers['www-authenticate']).toBe('Bearer');
    });

    it('ends every session and clears the cookie', async () => {
      const older = cookieOf(await login().expect(200));
      const rotated = await refresh(older).expect(200);
      const other = await login().expect(200);
      const { accessToken } = rotated.body as { accessToken: string };

      const res = await post('logout')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(204);

      expect(res.text).toBe('');
      expect(setCookie(res)).toBe(
        'refresh_token=; Path=/auth; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Strict',
      );
      await expect(activeTokens()).resolves.toBe(0);
      for (const current of [cookieOf(rotated), cookieOf(other)]) {
        const rejected = await refresh(current).expect(401);
        expect(rejected.body).toMatchObject({
          error: 'INVALID_REFRESH_TOKEN',
        });
      }
      await refresh(older).expect(401);
    });
  });
});

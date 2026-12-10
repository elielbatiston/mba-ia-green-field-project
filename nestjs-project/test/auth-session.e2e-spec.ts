import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  CREDENTIALS,
  accessTokenOf,
  cookieOf,
  errorCodeOf,
  login,
  refresh,
  register,
  registerConfirmed,
  setCookieOf,
} from './utils/auth-flows';
import { createE2eApp } from './utils/create-e2e-app';
import { cleanDatabase } from './utils/db-cleanup';
import { clearMailbox } from './utils/mailpit';

describe('Login, refresh and logout (e2e)', () => {
  let app: INestApplication<App>;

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

  describe('POST /auth/login', () => {
    it('returns the access token and sets the refresh cookie', async () => {
      await registerConfirmed(app);

      const res = await login(app).expect(200);

      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body).toEqual({
        accessToken: expect.any(String) as string,
        tokenType: 'Bearer',
        expiresIn: 900,
      });
      const cookie = setCookieOf(res);
      expect(cookie).toContain('Max-Age=604800');
      expect(cookie).toContain('Path=/auth');
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Strict');
      expect(cookie).not.toContain('Secure');
    });

    it('answers an unknown email exactly like a wrong password', async () => {
      await registerConfirmed(app);

      const unknown = await login(app, {
        email: 'nobody@mail.com',
        password: CREDENTIALS.password,
      }).expect(401);
      const wrong = await login(app, {
        email: CREDENTIALS.email,
        password: 'wrong-password',
      }).expect(401);

      expect(unknown.body).toEqual(wrong.body);
      expect(errorCodeOf(unknown)).toBe('INVALID_CREDENTIALS');
      expect(unknown.headers['www-authenticate']).toBe('Bearer');
      expect(wrong.headers['www-authenticate']).toBe('Bearer');
    });

    it('blocks an unconfirmed user only after checking the password', async () => {
      await register(app).expect(201);

      const right = await login(app).expect(403);
      const wrong = await login(app, {
        email: CREDENTIALS.email,
        password: 'wrong-password',
      }).expect(401);

      expect(errorCodeOf(right)).toBe('EMAIL_NOT_CONFIRMED');
      expect(errorCodeOf(wrong)).toBe('INVALID_CREDENTIALS');
    });

    it('validates the body', async () => {
      const res = await login(app, {
        email: 'ana@mail.com',
        password: '',
      }).expect(400);

      expect(errorCodeOf(res)).toBe('VALIDATION_ERROR');
    });
  });

  describe('POST /auth/refresh', () => {
    it('rotates the cookie and detects reuse', async () => {
      await registerConfirmed(app);
      const first = cookieOf(await login(app).expect(200));

      const rotated = await refresh(app, first).expect(200);
      const second = cookieOf(rotated);
      const reuse = await refresh(app, first).expect(401);
      const afterReuse = await refresh(app, second).expect(401);

      expect(rotated.headers['cache-control']).toBe('no-store');
      expect(accessTokenOf(rotated)).toEqual(expect.any(String));
      expect(second).not.toBe(first);
      expect(errorCodeOf(reuse)).toBe('TOKEN_REUSE_DETECTED');
      expect(reuse.headers['www-authenticate']).toBe('Bearer');
      expect(errorCodeOf(afterReuse)).toBe('INVALID_REFRESH_TOKEN');
    });

    it('rejects a request without the cookie', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/refresh')
        .expect(401);

      expect(errorCodeOf(res)).toBe('INVALID_REFRESH_TOKEN');
      expect(res.headers['www-authenticate']).toBe('Bearer');
    });
  });

  describe('POST /auth/logout', () => {
    it('clears the cookie and ends every session', async () => {
      await registerConfirmed(app);
      const laptop = await login(app).expect(200);
      const phone = await login(app).expect(200);

      const res = await request(app.getHttpServer())
        .post('/auth/logout')
        .set('Authorization', `Bearer ${accessTokenOf(laptop)}`)
        .expect(204);

      expect(res.text).toBe('');
      expect(setCookieOf(res)).toMatch(
        /^refresh_token=;.*Expires=Thu, 01 Jan 1970/,
      );
      for (const session of [laptop, phone]) {
        const denied = await refresh(app, cookieOf(session)).expect(401);
        expect(errorCodeOf(denied)).toBe('INVALID_REFRESH_TOKEN');
      }
    });

    it('requires an access token', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/logout')
        .expect(401);

      expect(errorCodeOf(res)).toBe('INVALID_ACCESS_TOKEN');
      expect(res.headers['www-authenticate']).toBe('Bearer');
    });
  });
});

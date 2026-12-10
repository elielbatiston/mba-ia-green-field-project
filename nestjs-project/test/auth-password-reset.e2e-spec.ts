import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import appConfig from '../src/config/app.config';
import {
  CREDENTIALS,
  cookieOf,
  errorCodeOf,
  login,
  refresh,
  register,
  registerConfirmed,
} from './utils/auth-flows';
import { createE2eApp } from './utils/create-e2e-app';
import { cleanDatabase } from './utils/db-cleanup';
import {
  clearMailbox,
  extractToken,
  findMessageIdsTo,
  waitForMessageTo,
} from './utils/mailpit';

describe('Password recovery (e2e)', () => {
  let app: INestApplication<App>;
  const { email } = CREDENTIALS;
  const newCredentials = { email, password: 'brand-new-password' };

  const forgot = (address: string) =>
    request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email: address });

  const reset = (token: string, password = newCredentials.password) =>
    request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token, password });

  const requestResetToken = async () => {
    await clearMailbox();
    await forgot(email).expect(204);
    return extractToken(await waitForMessageTo(email));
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

  it('emails a reset link to a registered address', async () => {
    await registerConfirmed(app);
    await clearMailbox();

    const res = await forgot(email).expect(204);

    expect(res.text).toBe('');
    const message = await waitForMessageTo(email);
    expect(message.HTML).toContain(
      `${appConfig().frontendUrl}/reset-password?token=`,
    );
  });

  it('answers 204 and sends nothing for an unknown email', async () => {
    const res = await forgot('nobody@mail.com').expect(204);

    expect(res.text).toBe('');
    await expect(findMessageIdsTo('nobody@mail.com')).resolves.toEqual([]);
  });

  it('replaces the password and revokes the existing sessions', async () => {
    await registerConfirmed(app);
    const session = await login(app).expect(200);
    const token = await requestResetToken();

    await reset(token).expect(204);

    await login(app, newCredentials).expect(200);
    const old = await login(app).expect(401);
    expect(errorCodeOf(old)).toBe('INVALID_CREDENTIALS');
    const denied = await refresh(app, cookieOf(session)).expect(401);
    expect(errorCodeOf(denied)).toBe('INVALID_REFRESH_TOKEN');
  });

  it('confirms an unconfirmed account', async () => {
    await register(app).expect(201);
    await waitForMessageTo(email);
    const token = await requestResetToken();

    await reset(token).expect(204);

    await login(app, newCredentials).expect(200);
  });

  it('rejects a used, replaced or expired token', async () => {
    await registerConfirmed(app);
    const replaced = await requestResetToken();
    const used = await requestResetToken();

    await reset(replaced).expect(400);
    await reset(used).expect(204);
    await reset(used).expect(400);

    const expired = await requestResetToken();
    await app
      .get(DataSource)
      .query(
        `UPDATE user_action_tokens SET expires_at = now() - interval '1 second'`,
      );
    const res = await reset(expired).expect(400);
    expect(errorCodeOf(res)).toBe('INVALID_OR_EXPIRED_TOKEN');
  });

  it.each([
    ['/auth/forgot-password', { email: 'not-an-email' }],
    ['/auth/reset-password', { token: 'a'.repeat(64), password: 'short' }],
  ])('validates the body of %s', async (path, body) => {
    const res = await request(app.getHttpServer())
      .post(path)
      .send(body)
      .expect(400);

    expect(errorCodeOf(res)).toBe('VALIDATION_ERROR');
  });
});

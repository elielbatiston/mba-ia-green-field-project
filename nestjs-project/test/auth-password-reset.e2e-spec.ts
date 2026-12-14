import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import appConfig from '../src/config/app.config';
import { User } from '../src/users/user.entity';
import { confirmUser } from './utils/confirm-user';
import { createE2eApp } from './utils/create-e2e-app';
import { cleanDatabase } from './utils/db-cleanup';
import { expireActionTokens } from './utils/expire-action-tokens';
import {
  clearMailbox,
  expectNoMessageTo,
  extractToken,
  waitForMessageTo,
} from './utils/mailpit';
import { cookieOf } from './utils/response-cookie';

describe('Password recovery (e2e)', () => {
  let app: INestApplication<App>;

  const email = 'ana@mail.com';
  const password = '12345678';
  const newPassword = 'new-password';

  const post = (path: string, body?: object) =>
    request(app.getHttpServer()).post(`/auth/${path}`).send(body);

  const refresh = (cookie: string) => post('refresh').set('Cookie', cookie);

  const login = (secret: string) => post('login', { email, password: secret });

  /** Requests a reset and returns the emailed token, emptying the mailbox. */
  const requestReset = async (): Promise<string> => {
    await post('forgot-password', { email }).expect(204);
    const token = extractToken(await waitForMessageTo(email));
    await clearMailbox();
    return token;
  };

  const reset = (token: string) =>
    post('reset-password', { token, password: newPassword });

  const expectInvalidToken = async (token: string) => {
    const res = await reset(token).expect(400);
    expect(res.body).toMatchObject({ error: 'INVALID_OR_EXPIRED_TOKEN' });
  };

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await cleanDatabase(app);
    await post('register', { email, password }).expect(201);
    // Awaited so that the confirmation email cannot arrive after the clear.
    await waitForMessageTo(email);
    await clearMailbox();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 204 and emails a reset link to a registered address', async () => {
    const res = await post('forgot-password', {
      email: ' Ana@Mail.com',
    }).expect(204);

    expect(res.text).toBe('');
    const message = await waitForMessageTo(email);
    expect(message.HTML).toContain(
      `${appConfig().frontendUrl}/reset-password?token=`,
    );
  });

  it('returns 204 and sends nothing for an unknown email', async () => {
    const res = await post('forgot-password', {
      email: 'nobody@mail.com',
    }).expect(204);

    expect(res.text).toBe('');
    await expectNoMessageTo('nobody@mail.com');
  });

  it('replaces the password and rejects the reuse of the token', async () => {
    await confirmUser(app, email);
    const token = await requestReset();

    const res = await reset(token).expect(204);

    expect(res.text).toBe('');
    await login(newPassword).expect(200);
    const old = await login(password).expect(401);
    expect(old.body).toMatchObject({ error: 'INVALID_CREDENTIALS' });
    await expectInvalidToken(token);
  });

  it('confirms an unconfirmed account', async () => {
    await reset(await requestReset()).expect(204);

    const user = await app
      .get(DataSource)
      .getRepository(User)
      .findOneByOrFail({ email });
    expect(user.emailConfirmedAt).toBeInstanceOf(Date);
    await login(newPassword).expect(200);
  });

  it('ends every earlier session', async () => {
    await confirmUser(app, email);
    const first = cookieOf(await login(password).expect(200));
    const rotated = cookieOf(await refresh(first).expect(200));
    const other = cookieOf(await login(password).expect(200));

    await reset(await requestReset()).expect(204);

    for (const cookie of [rotated, other]) {
      const res = await refresh(cookie).expect(401);
      expect(res.body).toMatchObject({ error: 'INVALID_REFRESH_TOKEN' });
    }
    // Only the status: past the grace window, an older cookie counts as reuse.
    await refresh(first).expect(401);
  });

  it('invalidates the first link when a second one is requested', async () => {
    const previous = await requestReset();
    const token = await requestReset();

    await expectInvalidToken(previous);
    await reset(token).expect(204);
  });

  it('rejects an expired token', async () => {
    const token = await requestReset();
    await expireActionTokens(app.get(DataSource));

    await expectInvalidToken(token);
  });

  it.each([
    ['forgot-password', { email: 'not-an-email' }],
    ['reset-password', { token: 'a'.repeat(64), password: 'short' }],
  ])('returns 400 VALIDATION_ERROR on %s', async (path, body) => {
    const res = await post(path, body).expect(400);

    expect(res.body).toMatchObject({ error: 'VALIDATION_ERROR' });
  });
});

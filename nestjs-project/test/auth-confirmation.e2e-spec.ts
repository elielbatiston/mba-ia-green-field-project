import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import {
  CREDENTIALS,
  errorCodeOf,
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

describe('Email confirmation (e2e)', () => {
  let app: INestApplication<App>;
  const { email } = CREDENTIALS;

  const confirm = (token: string) =>
    request(app.getHttpServer()).post('/auth/confirm-email').send({ token });

  const resend = (address: string) =>
    request(app.getHttpServer())
      .post('/auth/resend-confirmation')
      .send({ email: address });

  const registeredToken = async () => {
    await register(app).expect(201);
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

  it('confirms the account with the emailed token, only once', async () => {
    const token = await registeredToken();

    const res = await confirm(token).expect(204);
    const reuse = await confirm(token).expect(400);

    expect(res.text).toBe('');
    expect(errorCodeOf(reuse)).toBe('INVALID_OR_EXPIRED_TOKEN');
    const rows: { email_confirmed_at: Date | null }[] = await app
      .get(DataSource)
      .query('SELECT email_confirmed_at FROM users');
    expect(rows[0].email_confirmed_at).toBeInstanceOf(Date);
  });

  it('rejects an expired token', async () => {
    const token = await registeredToken();
    await app
      .get(DataSource)
      .query(
        `UPDATE user_action_tokens SET expires_at = now() - interval '1 second'`,
      );

    const res = await confirm(token).expect(400);

    expect(errorCodeOf(res)).toBe('INVALID_OR_EXPIRED_TOKEN');
  });

  it('resends a new token that replaces the previous one', async () => {
    const first = await registeredToken();
    await clearMailbox();

    await resend(email).expect(204);
    const second = extractToken(await waitForMessageTo(email));

    await confirm(first).expect(400);
    await confirm(second).expect(204);
  });

  it('answers 204 and sends nothing for an unknown email', async () => {
    const res = await resend('nobody@mail.com').expect(204);

    expect(res.text).toBe('');
    await expect(findMessageIdsTo('nobody@mail.com')).resolves.toEqual([]);
  });

  it('answers 204 and sends nothing for a confirmed email', async () => {
    await registerConfirmed(app);
    await clearMailbox();

    await resend(email).expect(204);

    await expect(findMessageIdsTo(email)).resolves.toEqual([]);
  });

  it.each([
    ['/auth/confirm-email', { token: 'abc' }],
    ['/auth/resend-confirmation', { email: 'not-an-email' }],
  ])('validates the body of %s', async (path, body) => {
    const res = await request(app.getHttpServer())
      .post(path)
      .send(body)
      .expect(400);

    expect(errorCodeOf(res)).toBe('VALIDATION_ERROR');
  });
});

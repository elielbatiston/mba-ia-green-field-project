import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { User } from '../src/users/user.entity';
import { createE2eApp } from './utils/create-e2e-app';
import { cleanDatabase } from './utils/db-cleanup';
import {
  clearMailbox,
  expectNoMessageTo,
  extractToken,
  waitForMessageTo,
} from './utils/mailpit';

describe('Email confirmation (e2e)', () => {
  let app: INestApplication<App>;

  const email = 'ana@mail.com';

  const post = (path: string, body: object) =>
    request(app.getHttpServer()).post(`/auth/${path}`).send(body);

  /** Registers `email` and returns the token it received, emptying the mailbox. */
  const register = async (): Promise<string> => {
    await post('register', { email, password: '12345678' }).expect(201);
    const token = extractToken(await waitForMessageTo(email));
    await clearMailbox();
    return token;
  };

  const emailConfirmedAt = async (): Promise<Date | null> =>
    (await app.get(DataSource).getRepository(User).findOneByOrFail({ email }))
      .emailConfirmedAt;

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

  it('confirms with the emailed token and rejects its reuse', async () => {
    const token = await register();

    const res = await post('confirm-email', { token }).expect(204);

    expect(res.text).toBe('');
    await expect(emailConfirmedAt()).resolves.toBeInstanceOf(Date);

    const reuse = await post('confirm-email', { token }).expect(400);
    expect(reuse.body).toEqual({
      statusCode: 400,
      error: 'INVALID_OR_EXPIRED_TOKEN',
      message: 'Token is invalid or has expired',
    });
  });

  it('resends to an unconfirmed user and invalidates the previous token', async () => {
    const previous = await register();

    const res = await post('resend-confirmation', {
      email: ' Ana@Mail.com',
    }).expect(204);

    expect(res.text).toBe('');
    const token = extractToken(await waitForMessageTo(email));
    await post('confirm-email', { token: previous }).expect(400);
    await post('confirm-email', { token }).expect(204);
  });

  it('returns 204 and sends nothing for a confirmed email', async () => {
    await post('confirm-email', { token: await register() }).expect(204);

    const res = await post('resend-confirmation', { email }).expect(204);

    expect(res.text).toBe('');
    await expectNoMessageTo(email);
  });

  it('returns 204 and sends nothing for an unknown email', async () => {
    const res = await post('resend-confirmation', {
      email: 'nobody@mail.com',
    }).expect(204);

    expect(res.text).toBe('');
    await expectNoMessageTo('nobody@mail.com');
  });

  it.each([
    ['confirm-email', { token: 'not-a-token' }],
    ['resend-confirmation', { email: 'not-an-email' }],
  ])('returns 400 VALIDATION_ERROR on %s', async (path, body) => {
    const res = await post(path, body).expect(400);

    expect(res.body).toMatchObject({ error: 'VALIDATION_ERROR' });
  });
});

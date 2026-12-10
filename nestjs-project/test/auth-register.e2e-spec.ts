import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import appConfig from '../src/config/app.config';
import mailConfig from '../src/mail/mail.config';
import { errorCodeOf, register } from './utils/auth-flows';
import { createE2eApp } from './utils/create-e2e-app';
import { cleanDatabase } from './utils/db-cleanup';
import { clearMailbox, waitForMessageTo } from './utils/mailpit';

const countRows = async (app: INestApplication, table: string) => {
  const rows: { count: string }[] = await app
    .get(DataSource)
    .query(`SELECT count(*) FROM "${table}"`);
  return Number(rows[0].count);
};

describe('POST /auth/register (e2e)', () => {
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

  it('creates the account and answers with the user representation', async () => {
    const res = await register(app, {
      email: 'Ana@Mail.com ',
      password: '12345678',
    }).expect(201);

    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({
      id: expect.any(String) as string,
      email: 'ana@mail.com',
      emailConfirmedAt: null,
      createdAt: expect.any(String) as string,
      channel: {
        id: expect.any(String) as string,
        handle: 'ana',
        name: 'ana',
        description: null,
      },
    });
  });

  it('sends the confirmation email', async () => {
    await register(app).expect(201);

    const message = await waitForMessageTo('ana@mail.com');

    expect(message.HTML).toContain(
      `${appConfig().frontendUrl}/confirm-email?token=`,
    );
  });

  it('rejects an email that differs only by case', async () => {
    await register(app).expect(201);

    const res = await register(app, {
      email: 'ANA@mail.com',
      password: '12345678',
    }).expect(409);

    expect(errorCodeOf(res)).toBe('EMAIL_ALREADY_EXISTS');
  });

  it('creates one account for two simultaneous registrations', async () => {
    const results = await Promise.all([register(app), register(app)]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    await expect(countRows(app, 'users')).resolves.toBe(1);
    await expect(countRows(app, 'channels')).resolves.toBe(1);
  });

  it('validates the body', async () => {
    const res = await register(app, {
      email: 'ana@mail.com',
      password: '1234567',
    }).expect(400);

    expect(errorCodeOf(res)).toBe('VALIDATION_ERROR');
  });
});

describe('POST /auth/register with SMTP unreachable (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createE2eApp((builder) =>
      builder
        .overrideProvider(mailConfig.KEY)
        .useValue({ ...mailConfig(), port: 1 }),
    );
    await cleanDatabase(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('still answers 201 and persists the account', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'ana@mail.com', password: '12345678' })
      .expect(201);

    await expect(countRows(app, 'users')).resolves.toBe(1);
    await expect(countRows(app, 'channels')).resolves.toBe(1);
    await expect(countRows(app, 'user_action_tokens')).resolves.toBe(1);
  });
});

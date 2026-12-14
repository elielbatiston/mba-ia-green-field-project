import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import appConfig from '../src/config/app.config';
import mailConfig from '../src/mail/mail.config';
import { UserResponseDto } from '../src/users/dto/user-response.dto';
import { countAccountRows } from './utils/count-account-rows';
import { createE2eApp } from './utils/create-e2e-app';
import { cleanDatabase } from './utils/db-cleanup';
import { clearMailbox, waitForMessageTo } from './utils/mailpit';

describe('POST /auth/register (e2e)', () => {
  let app: INestApplication<App>;

  const password = '12345678';

  const register = (body: object) =>
    request(app.getHttpServer()).post('/auth/register').send(body);

  describe('with the mail server available', () => {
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

    it('returns 201 with the user and Cache-Control: no-store', async () => {
      const res = await register({ email: 'Ana@Mail.com ', password })
        .expect(201)
        .expect('Cache-Control', 'no-store');

      const body = res.body as UserResponseDto;
      expect(body).toEqual({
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
      expect(new Date(body.createdAt).toISOString()).toBe(body.createdAt);
      await waitForMessageTo('ana@mail.com');
    });

    it('delivers the confirmation link to the registered address', async () => {
      await register({ email: 'ana@mail.com', password }).expect(201);

      const message = await waitForMessageTo('ana@mail.com');

      expect(message.HTML).toContain(
        `${appConfig().frontendUrl}/confirm-email?token=`,
      );
    });

    it('returns 409 for an email that differs only by case', async () => {
      await register({ email: 'ana@mail.com', password }).expect(201);

      const res = await register({ email: 'ANA@mail.com', password }).expect(
        409,
      );

      expect(res.body).toEqual({
        statusCode: 409,
        error: 'EMAIL_ALREADY_EXISTS',
        message: 'Email is already registered',
      });
    });

    it('returns one 201 and one 409 for simultaneous requests', async () => {
      const responses = await Promise.all([
        register({ email: 'ana@mail.com', password }),
        register({ email: 'ana@mail.com', password }),
      ]);

      expect(responses.map((res) => res.status).sort()).toEqual([201, 409]);
      await expect(countAccountRows(app.get(DataSource))).resolves.toEqual({
        users: 1,
        channels: 1,
        tokens: 1,
      });
    });

    it('returns 400 VALIDATION_ERROR for a 7-character password', async () => {
      const res = await register({
        email: 'ana@mail.com',
        password: '1234567',
      }).expect(400);

      expect(res.body).toMatchObject({
        statusCode: 400,
        error: 'VALIDATION_ERROR',
      });
    });
  });

  describe('with the mail server unreachable', () => {
    beforeAll(async () => {
      app = await createE2eApp((builder) =>
        builder
          .overrideProvider(mailConfig.KEY)
          .useValue({ ...mailConfig(), port: 1 }),
      );
    });

    beforeEach(async () => {
      await cleanDatabase(app);
    });

    afterAll(async () => {
      await app.close();
    });

    it('still returns 201 and persists the account', async () => {
      await register({ email: 'ana@mail.com', password }).expect(201);

      await expect(countAccountRows(app.get(DataSource))).resolves.toEqual({
        users: 1,
        channels: 1,
        tokens: 1,
      });
    });
  });
});

import { INestApplication } from '@nestjs/common';
import { createTestApp, TestApp } from '../support/test-app';
import {
  confirmEmail,
  login,
  register,
  registerAndConfirm,
  VALID_PASSWORD,
} from '../support/auth-helpers';
import request from 'supertest';

const HOUR_MS = 60 * 60 * 1000;

describe('confirmação de e-mail', () => {
  let ctx: TestApp;
  let app: INestApplication;

  beforeEach(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterEach(async () => {
    await app.close();
  });

  describe('POST /api/auth/confirm-email', () => {
    it('ativa a conta com um token válido e libera o login', async () => {
      await register(app, 'ana@example.com');
      const token = ctx.mail.tokenFor('ana@example.com', '/confirm-email');

      const response = await confirmEmail(app, token);

      expect(response.status).toBe(200);
      expect(ctx.db.findUserByEmail('ana@example.com')?.isEmailConfirmed).toBe(
        true,
      );
      expect((await login(app, 'ana@example.com')).status).toBe(200);
    });

    it('retorna 400 para um token que nunca foi emitido', async () => {
      await register(app, 'ana@example.com');

      const response = await confirmEmail(
        app,
        'token-inventado-que-nao-existe-1234567890',
      );

      expect(response.status).toBe(400);
      expect(response.body.code).toBe('INVALID_ACTION_TOKEN');
      expect(ctx.db.findUserByEmail('ana@example.com')?.isEmailConfirmed).toBe(
        false,
      );
    });

    it('retorna 400 ao reutilizar um token já consumido', async () => {
      await register(app, 'ana@example.com');
      const token = ctx.mail.tokenFor('ana@example.com', '/confirm-email');
      expect((await confirmEmail(app, token)).status).toBe(200);

      const second = await confirmEmail(app, token);

      expect(second.status).toBe(400);
      expect(second.body.code).toBe('INVALID_ACTION_TOKEN');
    });

    it('retorna 400 para um token expirado', async () => {
      await register(app, 'ana@example.com');
      const token = ctx.mail.tokenFor('ana@example.com', '/confirm-email');
      ctx.clock.advance(24 * HOUR_MS + 1);

      const response = await confirmEmail(app, token);

      expect(response.status).toBe(400);
      expect(ctx.db.findUserByEmail('ana@example.com')?.isEmailConfirmed).toBe(
        false,
      );
    });

    it('aceita o token no limite exato de validade menos um milissegundo', async () => {
      await register(app, 'ana@example.com');
      const token = ctx.mail.tokenFor('ana@example.com', '/confirm-email');
      ctx.clock.advance(24 * HOUR_MS - 1);

      expect((await confirmEmail(app, token)).status).toBe(200);
    });

    it('retorna 400 quando o token é vazio ou curto demais', async () => {
      const response = await confirmEmail(app, 'curto');

      expect(response.status).toBe(400);
    });

    it('confirma somente a conta dona do token', async () => {
      await register(app, 'ana@example.com');
      await register(app, 'bia@example.com');
      const anaToken = ctx.mail.tokenFor('ana@example.com', '/confirm-email');

      // Consome o token de Ana: somente Ana deve ficar confirmada.
      await confirmEmail(app, anaToken);

      expect(ctx.db.findUserByEmail('ana@example.com')?.isEmailConfirmed).toBe(
        true,
      );
      expect(ctx.db.findUserByEmail('bia@example.com')?.isEmailConfirmed).toBe(
        false,
      );
    });
  });

  describe('POST /api/auth/resend-confirmation', () => {
    it('envia um novo link e invalida o anterior', async () => {
      await register(app, 'ana@example.com');
      const firstToken = ctx.mail.tokenFor('ana@example.com', '/confirm-email');

      const response = await request(app.getHttpServer())
        .post('/api/auth/resend-confirmation')
        .send({ email: 'ana@example.com' });

      expect(response.status).toBe(202);
      expect(ctx.mail.messagesTo('ana@example.com')).toHaveLength(2);
      const secondToken = ctx.mail.tokenFor(
        'ana@example.com',
        '/confirm-email',
      );
      expect(secondToken).not.toBe(firstToken);

      expect((await confirmEmail(app, firstToken)).status).toBe(400);
      expect((await confirmEmail(app, secondToken)).status).toBe(200);
    });

    it('responde 202 sem enviar e-mail para e-mail desconhecido', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/resend-confirmation')
        .send({ email: 'ninguem@example.com' });

      expect(response.status).toBe(202);
      expect(ctx.mail.sent).toHaveLength(0);
    });

    it('responde 202 sem enviar e-mail quando a conta já está confirmada', async () => {
      await registerAndConfirm(app, ctx.mail, 'ana@example.com');
      const sentBefore = ctx.mail.sent.length;

      const response = await request(app.getHttpServer())
        .post('/api/auth/resend-confirmation')
        .send({ email: 'ana@example.com' });

      expect(response.status).toBe(202);
      expect(ctx.mail.sent).toHaveLength(sentBefore);
    });

    it('normaliza o e-mail informado', async () => {
      await register(app, 'ana@example.com');

      const response = await request(app.getHttpServer())
        .post('/api/auth/resend-confirmation')
        .send({ email: '  ANA@example.com ' });

      expect(response.status).toBe(202);
      expect(ctx.mail.messagesTo('ana@example.com')).toHaveLength(2);
    });

    it('retorna 400 para e-mail inválido', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/resend-confirmation')
        .send({ email: 'invalido' });

      expect(response.status).toBe(400);
    });
  });

  it('mantém a senha original mesmo após confirmar', async () => {
    await registerAndConfirm(app, ctx.mail, 'ana@example.com');

    expect((await login(app, 'ana@example.com', VALID_PASSWORD)).status).toBe(
      200,
    );
  });
});

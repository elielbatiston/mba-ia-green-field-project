import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, TestApp } from '../support/test-app';
import {
  login,
  loginSession,
  NEW_PASSWORD,
  refresh,
  register,
  registerAndConfirm,
  VALID_PASSWORD,
} from '../support/auth-helpers';

const MINUTE_MS = 60 * 1000;

describe('recuperação de senha', () => {
  let ctx: TestApp;
  let app: INestApplication;

  const forgot = (email: string) =>
    request(app.getHttpServer())
      .post('/api/auth/forgot-password')
      .send({ email });

  const reset = (token: string, password: string) =>
    request(app.getHttpServer())
      .post('/api/auth/reset-password')
      .send({ token, password });

  beforeEach(async () => {
    ctx = await createTestApp();
    app = ctx.app;
    await registerAndConfirm(app, ctx.mail, 'ana@example.com');
  });

  afterEach(async () => {
    await app.close();
  });

  describe('POST /api/auth/forgot-password', () => {
    it('envia o link de redefinição para conta confirmada e responde 202', async () => {
      const response = await forgot('ana@example.com');

      expect(response.status).toBe(202);
      const token = ctx.mail.tokenFor('ana@example.com', '/reset-password');
      expect(token).toEqual(expect.any(String));
    });

    it('responde 202 sem enviar e-mail para e-mail desconhecido (sem enumeração)', async () => {
      const sentBefore = ctx.mail.sent.length;

      const response = await forgot('ninguem@example.com');

      expect(response.status).toBe(202);
      expect(ctx.mail.sent).toHaveLength(sentBefore);
    });

    it('responde 202 sem enviar e-mail para conta ainda não confirmada', async () => {
      await register(app, 'bia@example.com');
      const sentBefore = ctx.mail.sent.length;

      const response = await forgot('bia@example.com');

      expect(response.status).toBe(202);
      expect(ctx.mail.sent).toHaveLength(sentBefore);
    });

    it('normaliza o e-mail informado', async () => {
      const response = await forgot('  ANA@example.com ');

      expect(response.status).toBe(202);
      expect(
        ctx.mail
          .messagesTo('ana@example.com')
          .some((m) => m.text.includes('/reset-password')),
      ).toBe(true);
    });

    it('invalida o link anterior ao solicitar um novo', async () => {
      await forgot('ana@example.com');
      const firstToken = ctx.mail.tokenFor(
        'ana@example.com',
        '/reset-password',
      );
      await forgot('ana@example.com');
      const secondToken = ctx.mail.tokenFor(
        'ana@example.com',
        '/reset-password',
      );

      expect((await reset(firstToken, NEW_PASSWORD)).status).toBe(400);
      expect((await reset(secondToken, NEW_PASSWORD)).status).toBe(200);
    });

    it('retorna 400 para e-mail inválido', async () => {
      expect((await forgot('nao-e-email')).status).toBe(400);
    });
  });

  describe('POST /api/auth/reset-password', () => {
    it('define a nova senha: o login com a senha nova funciona e a antiga deixa de funcionar', async () => {
      await forgot('ana@example.com');
      const token = ctx.mail.tokenFor('ana@example.com', '/reset-password');

      const response = await reset(token, NEW_PASSWORD);

      expect(response.status).toBe(200);
      expect((await login(app, 'ana@example.com', NEW_PASSWORD)).status).toBe(
        200,
      );
      expect((await login(app, 'ana@example.com', VALID_PASSWORD)).status).toBe(
        401,
      );
    });

    it('armazena apenas um novo hash argon2id, nunca a senha em texto puro', async () => {
      await forgot('ana@example.com');
      await reset(
        ctx.mail.tokenFor('ana@example.com', '/reset-password'),
        NEW_PASSWORD,
      );

      const hash =
        ctx.db.findUserByEmail('ana@example.com')?.passwordHash ?? '';
      expect(hash).toMatch(/^\$argon2id\$/);
      expect(hash).not.toContain(NEW_PASSWORD);
    });

    it('encerra todas as sessões ativas do usuário', async () => {
      const session = await loginSession(app, 'ana@example.com');
      await forgot('ana@example.com');
      await reset(
        ctx.mail.tokenFor('ana@example.com', '/reset-password'),
        NEW_PASSWORD,
      );

      expect((await refresh(app, session.cookie)).status).toBe(401);
    });

    it('retorna 400 ao reutilizar o mesmo token', async () => {
      await forgot('ana@example.com');
      const token = ctx.mail.tokenFor('ana@example.com', '/reset-password');
      expect((await reset(token, NEW_PASSWORD)).status).toBe(200);

      const second = await reset(token, 'OutraSenha789');

      expect(second.status).toBe(400);
      expect(second.body.code).toBe('INVALID_ACTION_TOKEN');
    });

    it('retorna 400 para um token expirado (após 60 minutos)', async () => {
      await forgot('ana@example.com');
      const token = ctx.mail.tokenFor('ana@example.com', '/reset-password');
      ctx.clock.advance(60 * MINUTE_MS + 1);

      const response = await reset(token, NEW_PASSWORD);

      expect(response.status).toBe(400);
      expect((await login(app, 'ana@example.com', VALID_PASSWORD)).status).toBe(
        200,
      );
    });

    it('aceita o token até o limite de validade', async () => {
      await forgot('ana@example.com');
      const token = ctx.mail.tokenFor('ana@example.com', '/reset-password');
      ctx.clock.advance(60 * MINUTE_MS - 1);

      expect((await reset(token, NEW_PASSWORD)).status).toBe(200);
    });

    it('retorna 400 para token inventado', async () => {
      const response = await reset(
        'token-inventado-que-nao-existe-1234567890',
        NEW_PASSWORD,
      );

      expect(response.status).toBe(400);
    });

    it('não aceita token de confirmação de e-mail para redefinir senha', async () => {
      await register(app, 'bia@example.com');
      const confirmationToken = ctx.mail.tokenFor(
        'bia@example.com',
        '/confirm-email',
      );

      const response = await reset(confirmationToken, NEW_PASSWORD);

      expect(response.status).toBe(400);
    });

    it.each([
      ['curta', 'Abc12'],
      ['sem número', 'SenhaSemNumero'],
      ['sem letra', '123456789'],
    ])(
      'retorna 400 para senha inválida (%s) e mantém o token utilizável',
      async (_label, weak) => {
        await forgot('ana@example.com');
        const token = ctx.mail.tokenFor('ana@example.com', '/reset-password');

        expect((await reset(token, weak)).status).toBe(400);
        expect((await reset(token, NEW_PASSWORD)).status).toBe(200);
      },
    );
  });
});

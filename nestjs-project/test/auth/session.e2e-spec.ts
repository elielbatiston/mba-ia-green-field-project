import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { createTestApp, TestApp } from '../support/test-app';
import {
  loginSession,
  logout,
  me,
  refresh,
  registerAndConfirm,
} from '../support/auth-helpers';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('sessão: /me, /refresh e /logout', () => {
  let ctx: TestApp;
  let app: INestApplication;

  beforeEach(async () => {
    ctx = await createTestApp();
    app = ctx.app;
    await registerAndConfirm(app, ctx.mail, 'ana@example.com');
  });

  afterEach(async () => {
    await app.close();
  });

  describe('GET /api/auth/me (rota protegida)', () => {
    it('retorna o perfil e o canal do usuário autenticado', async () => {
      const { accessToken } = await loginSession(app, 'ana@example.com');

      const response = await me(app, accessToken);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        id: ctx.db.findUserByEmail('ana@example.com')?.id,
        email: 'ana@example.com',
        emailConfirmed: true,
        channel: { id: expect.any(String), name: 'ana' },
      });
      expect(response.body).not.toHaveProperty('passwordHash');
    });

    it('retorna 401 sem header Authorization', async () => {
      expect((await me(app)).status).toBe(401);
    });

    it('retorna 401 para esquema diferente de Bearer', async () => {
      const { accessToken } = await loginSession(app, 'ana@example.com');

      const response = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Basic ${accessToken}`);

      expect(response.status).toBe(401);
    });

    it('retorna 401 para token com assinatura adulterada', async () => {
      const { accessToken } = await loginSession(app, 'ana@example.com');
      const [header, payload, signature] = accessToken.split('.');
      const tampered = `${header}.${payload}.${signature.slice(0, -2)}AA`;

      expect((await me(app, tampered)).status).toBe(401);
    });

    it('retorna 401 para token assinado com outro segredo', async () => {
      const forged = new JwtService({
        secret: 'outro-segredo-completamente-diferente-123',
      }).sign({
        sub: ctx.db.findUserByEmail('ana@example.com')?.id,
      });

      expect((await me(app, forged)).status).toBe(401);
    });

    it('retorna 401 para token expirado', async () => {
      const expired = new JwtService({
        secret: 'test-access-secret-with-at-least-32-characters',
      }).sign({ sub: 'qualquer', exp: Math.floor(Date.now() / 1000) - 60 });

      expect((await me(app, expired)).status).toBe(401);
    });

    it('retorna 401 para token com algoritmo "none"', async () => {
      const header = Buffer.from(
        JSON.stringify({ alg: 'none', typ: 'JWT' }),
      ).toString('base64url');
      const payload = Buffer.from(
        JSON.stringify({ sub: ctx.db.findUserByEmail('ana@example.com')?.id }),
      ).toString('base64url');

      expect((await me(app, `${header}.${payload}.`)).status).toBe(401);
    });

    it('retorna 401 para token sem o claim sub', async () => {
      const token = new JwtService({
        secret: 'test-access-secret-with-at-least-32-characters',
      }).sign({ role: 'admin' });

      expect((await me(app, token)).status).toBe(401);
    });

    it('retorna 401 quando o usuário do token não existe mais', async () => {
      const token = new JwtService({
        secret: 'test-access-secret-with-at-least-32-characters',
      }).sign({ sub: '00000000-0000-4000-8000-000000000000' });

      expect((await me(app, token)).status).toBe(401);
    });
  });

  describe('POST /api/auth/refresh', () => {
    it('emite um novo access token e rotaciona o refresh token', async () => {
      const { cookie } = await loginSession(app, 'ana@example.com');

      const response = await refresh(app, cookie);

      expect(response.status).toBe(200);
      expect(response.body.accessToken).toEqual(expect.any(String));
      const newCookie = String(response.headers['set-cookie']);
      expect(newCookie).toContain('refresh_token=');
      expect(newCookie).not.toContain(cookie.split('=')[1]);
    });

    it('permite encadear várias rotações sucessivas', async () => {
      let { cookie } = await loginSession(app, 'ana@example.com');

      for (let i = 0; i < 3; i++) {
        const response = await refresh(app, cookie);
        expect(response.status).toBe(200);
        cookie = (
          response.headers['set-cookie'] as unknown as string[]
        )[0].split(';')[0];
      }
    });

    it('detecta reuso de refresh token: revoga toda a família, inclusive o token mais recente', async () => {
      const { cookie: original } = await loginSession(app, 'ana@example.com');
      const rotated = await refresh(app, original);
      const newestCookie = (
        rotated.headers['set-cookie'] as unknown as string[]
      )[0].split(';')[0];

      // Reapresentar o token original (já revogado) sinaliza roubo.
      const reuse = await refresh(app, original);
      expect(reuse.status).toBe(401);

      // A sessão legítima mais recente também foi encerrada.
      const afterReuse = await refresh(app, newestCookie);
      expect(afterReuse.status).toBe(401);
    });

    it('não afeta outras famílias (outro login continua válido após reuso)', async () => {
      const first = await loginSession(app, 'ana@example.com');
      const second = await loginSession(app, 'ana@example.com');

      await refresh(app, first.cookie);
      await refresh(app, first.cookie); // reuso na primeira família

      expect((await refresh(app, second.cookie)).status).toBe(200);
    });

    it('retorna 401 sem cookie', async () => {
      expect((await refresh(app)).status).toBe(401);
    });

    it('retorna 401 para refresh token desconhecido', async () => {
      const response = await refresh(
        app,
        'refresh_token=token-que-nao-existe-em-lugar-nenhum',
      );

      expect(response.status).toBe(401);
      expect(response.body.code).toBe('INVALID_REFRESH_TOKEN');
    });

    it('retorna 401 para refresh token expirado', async () => {
      const { cookie } = await loginSession(app, 'ana@example.com');
      ctx.clock.advance(7 * DAY_MS + 1);

      expect((await refresh(app, cookie)).status).toBe(401);
    });

    it('retorna 401 quando a conta deixou de estar confirmada', async () => {
      const { cookie } = await loginSession(app, 'ana@example.com');
      const user = ctx.db.findUserByEmail('ana@example.com');
      if (user) {
        user.emailConfirmedAt = null;
      }

      expect((await refresh(app, cookie)).status).toBe(401);
    });
  });

  describe('POST /api/auth/logout', () => {
    it('revoga o refresh token, limpa o cookie e responde 204', async () => {
      const { cookie } = await loginSession(app, 'ana@example.com');

      const response = await logout(app, cookie);

      expect(response.status).toBe(204);
      const clearCookie = String(response.headers['set-cookie']);
      expect(clearCookie).toContain('refresh_token=;');
      expect(clearCookie).toContain('Path=/api/auth');
      expect((await refresh(app, cookie)).status).toBe(401);
    });

    it('é idempotente: sem cookie ou com token desconhecido também responde 204', async () => {
      expect((await logout(app)).status).toBe(204);
      expect((await logout(app, 'refresh_token=desconhecido')).status).toBe(
        204,
      );
    });

    it('encerra somente a sessão informada, mantendo outras ativas', async () => {
      const first = await loginSession(app, 'ana@example.com');
      const second = await loginSession(app, 'ana@example.com');

      await logout(app, first.cookie);

      expect((await refresh(app, first.cookie)).status).toBe(401);
      expect((await refresh(app, second.cookie)).status).toBe(200);
    });

    it('não invalida o access token já emitido (validade curta, sem lista de revogação)', async () => {
      const { accessToken, cookie } = await loginSession(
        app,
        'ana@example.com',
      );
      await logout(app, cookie);

      expect((await me(app, accessToken)).status).toBe(200);
    });
  });
});

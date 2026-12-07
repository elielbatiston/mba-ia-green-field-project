import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, TestApp } from '../support/test-app';
import {
  extractRefreshCookie,
  login,
  register,
  registerAndConfirm,
  VALID_PASSWORD,
} from '../support/auth-helpers';

describe('POST /api/auth/login', () => {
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

  it('retorna access token no corpo e refresh token apenas em cookie httpOnly', async () => {
    const response = await login(app, 'ana@example.com');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      accessToken: expect.any(String),
      tokenType: 'Bearer',
      expiresIn: 900,
    });
    expect(response.body).not.toHaveProperty('refreshToken');

    const setCookie = String(response.headers['set-cookie']);
    expect(setCookie).toContain('refresh_token=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Strict');
    expect(setCookie).toContain('Path=/api/auth');
    expect(setCookie).toContain('Max-Age=604800');
    expect(setCookie).not.toContain('Secure');
  });

  it('emite um JWT HS256 com o id do usuário no claim sub', async () => {
    const response = await login(app, 'ana@example.com');

    const [headerPart, payloadPart] = (
      response.body.accessToken as string
    ).split('.');
    const decode = (part: string) =>
      JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Record<
        string,
        unknown
      >;
    const header = decode(headerPart);
    const payload = decode(payloadPart);
    expect(header).toMatchObject({ alg: 'HS256', typ: 'JWT' });
    expect(payload.sub).toBe(ctx.db.findUserByEmail('ana@example.com')?.id);
    expect(typeof payload.exp).toBe('number');
  });

  it('aceita o e-mail em outra capitalização e com espaços', async () => {
    const response = await login(app, '  ANA@Example.com ');

    expect(response.status).toBe(200);
  });

  it('retorna 401 para senha incorreta', async () => {
    const response = await login(app, 'ana@example.com', 'SenhaErrada999');

    expect(response.status).toBe(401);
    expect(response.body.code).toBe('INVALID_CREDENTIALS');
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('retorna 401 com a mesma mensagem para e-mail inexistente (sem enumeração)', async () => {
    const wrongPassword = await login(app, 'ana@example.com', 'SenhaErrada999');
    const unknownUser = await login(
      app,
      'ninguem@example.com',
      'SenhaErrada999',
    );

    expect(unknownUser.status).toBe(401);
    expect(unknownUser.body).toEqual(wrongPassword.body);
  });

  it('retorna 403 quando a conta ainda não foi confirmada, mesmo com senha correta', async () => {
    await register(app, 'bia@example.com');

    const response = await login(app, 'bia@example.com');

    expect(response.status).toBe(403);
    expect(response.body.code).toBe('EMAIL_NOT_CONFIRMED');
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('não revela existência de conta não confirmada com senha errada (retorna 401)', async () => {
    await register(app, 'bia@example.com');

    const response = await login(app, 'bia@example.com', 'SenhaErrada999');

    expect(response.status).toBe(401);
  });

  it('retorna 400 quando a senha não é informada', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'ana@example.com' });

    expect(response.status).toBe(400);
  });

  it('retorna 400 para payload com campos extras', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'ana@example.com',
        password: VALID_PASSWORD,
        extra: true,
      });

    expect(response.status).toBe(400);
  });

  it('cria uma nova família de refresh token a cada login', async () => {
    const first = await login(app, 'ana@example.com');
    const second = await login(app, 'ana@example.com');

    const families = new Set(
      [...ctx.db.refreshTokens.values()].map((token) => token.familyId),
    );
    expect(families.size).toBe(2);
    expect(extractRefreshCookie(first)).not.toEqual(
      extractRefreshCookie(second),
    );
  });
});

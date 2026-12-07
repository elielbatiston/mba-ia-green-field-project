import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { FakeMailSender } from './fakes';

export const VALID_PASSWORD = 'Senha123';
export const NEW_PASSWORD = 'NovaSenha456';

const api = (app: INestApplication) => request(app.getHttpServer());

export function register(
  app: INestApplication,
  email: string,
  password = VALID_PASSWORD,
) {
  return api(app).post('/api/auth/register').send({ email, password });
}

export function confirmEmail(app: INestApplication, token: string) {
  return api(app).post('/api/auth/confirm-email').send({ token });
}

export function login(
  app: INestApplication,
  email: string,
  password = VALID_PASSWORD,
) {
  return api(app).post('/api/auth/login').send({ email, password });
}

export function refresh(app: INestApplication, cookie?: string) {
  const req = api(app).post('/api/auth/refresh');
  return cookie ? req.set('Cookie', cookie) : req;
}

export function logout(app: INestApplication, cookie?: string) {
  const req = api(app).post('/api/auth/logout');
  return cookie ? req.set('Cookie', cookie) : req;
}

export function me(app: INestApplication, accessToken?: string) {
  const req = api(app).get('/api/auth/me');
  return accessToken ? req.set('Authorization', `Bearer ${accessToken}`) : req;
}

/** Cadastra e confirma a conta usando o token recebido por e-mail. */
export async function registerAndConfirm(
  app: INestApplication,
  mail: FakeMailSender,
  email: string,
  password = VALID_PASSWORD,
): Promise<void> {
  const response = await register(app, email, password);
  if (response.status !== 201) {
    throw new Error(
      `Falha no cadastro de teste: ${response.status} ${JSON.stringify(response.body)}`,
    );
  }
  const token = mail.tokenFor(email.trim().toLowerCase(), '/confirm-email');
  const confirmation = await confirmEmail(app, token);
  if (confirmation.status !== 200) {
    throw new Error(`Falha na confirmação de teste: ${confirmation.status}`);
  }
}

/** Faz login e devolve o access token e o cookie `refresh_token=...` pronto para reenvio. */
export async function loginSession(
  app: INestApplication,
  email: string,
  password = VALID_PASSWORD,
): Promise<{ accessToken: string; cookie: string }> {
  const response = await login(app, email, password);
  if (response.status !== 200) {
    throw new Error(`Falha no login de teste: ${response.status}`);
  }
  return {
    accessToken: response.body.accessToken as string,
    cookie: extractRefreshCookie(response),
  };
}

/** Extrai `refresh_token=<valor>` do header Set-Cookie. */
export function extractRefreshCookie(response: request.Response): string {
  const header = response.headers['set-cookie'] as unknown as
    string[] | string | undefined;
  const cookies = Array.isArray(header) ? header : header ? [header] : [];
  const cookie = cookies.find((value) => value.startsWith('refresh_token='));
  if (!cookie) {
    throw new Error('Cookie refresh_token ausente na resposta');
  }
  return cookie.split(';')[0];
}

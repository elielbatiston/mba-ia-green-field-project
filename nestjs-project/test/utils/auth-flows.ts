import { INestApplication } from '@nestjs/common';
import request, { Response } from 'supertest';
import { App } from 'supertest/types';
import { extractToken, waitForMessageTo } from './mailpit';

export const CREDENTIALS = {
  email: 'ana@mail.com',
  password: 'correct-horse',
};

export function register(
  app: INestApplication<App>,
  credentials = CREDENTIALS,
) {
  return request(app.getHttpServer()).post('/auth/register').send(credentials);
}

/** Registers and confirms through the link received in Mailpit. */
export async function registerConfirmed(
  app: INestApplication<App>,
  credentials = CREDENTIALS,
): Promise<void> {
  await register(app, credentials).expect(201);
  const message = await waitForMessageTo(credentials.email);
  await request(app.getHttpServer())
    .post('/auth/confirm-email')
    .send({ token: extractToken(message) })
    .expect(204);
}

export function login(app: INestApplication<App>, credentials = CREDENTIALS) {
  return request(app.getHttpServer()).post('/auth/login').send(credentials);
}

export function refresh(app: INestApplication<App>, cookie: string) {
  return request(app.getHttpServer())
    .post('/auth/refresh')
    .set('Cookie', cookie);
}

/** The whole `Set-Cookie` line of the refresh token. */
export function setCookieOf(response: Response): string {
  const header = response.headers['set-cookie'] as unknown as string[];
  const line = header.find((value) => value.startsWith('refresh_token='));
  if (!line) {
    throw new Error('No refresh_token cookie in the response');
  }
  return line;
}

/** The `name=value` pair to send back in a `Cookie` header. */
export const cookieOf = (response: Response): string =>
  setCookieOf(response).split(';')[0];

export const accessTokenOf = (response: Response): string =>
  (response.body as { accessToken: string }).accessToken;

export const errorCodeOf = (response: Response): string =>
  (response.body as { error: string }).error;

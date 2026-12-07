import 'reflect-metadata';
import { validateEnv } from './env.validation';

const VALID_ENV: Record<string, string> = {
  APP_URL: 'http://localhost:3001',
  CORS_ORIGIN: 'http://localhost:3001',
  DB_HOST: 'localhost',
  DB_USERNAME: 'streamtube',
  DB_PASSWORD: 'streamtube',
  DB_NAME: 'streamtube',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
  SMTP_HOST: 'localhost',
  MAIL_FROM: 'StreamTube <no-reply@streamtube.local>',
};

describe('validateEnv', () => {
  it('aceita um ambiente válido e aplica os padrões', () => {
    const env = validateEnv({ ...VALID_ENV });

    expect(env).toMatchObject({
      NODE_ENV: 'development',
      PORT: 3000,
      DB_PORT: 5432,
      JWT_ACCESS_TTL_SECONDS: 900,
      REFRESH_TOKEN_TTL_DAYS: 7,
      EMAIL_CONFIRMATION_TTL_HOURS: 24,
      PASSWORD_RESET_TTL_MINUTES: 60,
      SMTP_PORT: 1025,
      THROTTLE_TTL_MS: 60000,
      THROTTLE_LIMIT: 100,
    });
  });

  it('converte valores numéricos vindos como string', () => {
    const env = validateEnv({
      ...VALID_ENV,
      PORT: '8080',
      DB_PORT: '6543',
      REFRESH_TOKEN_TTL_DAYS: '30',
    });

    expect(env.PORT).toBe(8080);
    expect(env.DB_PORT).toBe(6543);
    expect(env.REFRESH_TOKEN_TTL_DAYS).toBe(30);
  });

  it('rejeita JWT_ACCESS_SECRET com menos de 32 caracteres', () => {
    expect(() =>
      validateEnv({ ...VALID_ENV, JWT_ACCESS_SECRET: 'curto' }),
    ).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('rejeita NODE_ENV desconhecido', () => {
    expect(() => validateEnv({ ...VALID_ENV, NODE_ENV: 'staging' })).toThrow(
      /NODE_ENV/,
    );
  });

  it('rejeita APP_URL que não é uma URL', () => {
    expect(() => validateEnv({ ...VALID_ENV, APP_URL: 'nao-e-url' })).toThrow(
      /APP_URL/,
    );
  });

  it('rejeita variáveis obrigatórias ausentes, listando todas as falhas', () => {
    expect(() => validateEnv({})).toThrow(
      /APP_URL[\s\S]*DB_HOST[\s\S]*JWT_ACCESS_SECRET/,
    );
  });

  it('rejeita porta fora da faixa válida', () => {
    expect(() => validateEnv({ ...VALID_ENV, PORT: '70000' })).toThrow(/PORT/);
  });

  it('rejeita TTL de acesso abaixo de 60 segundos', () => {
    expect(() =>
      validateEnv({ ...VALID_ENV, JWT_ACCESS_TTL_SECONDS: '5' }),
    ).toThrow(/JWT_ACCESS_TTL_SECONDS/);
  });

  it('aceita SMTP sem credenciais (Mailpit)', () => {
    expect(() =>
      validateEnv({ ...VALID_ENV, SMTP_USER: '', SMTP_PASSWORD: '' }),
    ).not.toThrow();
  });
});

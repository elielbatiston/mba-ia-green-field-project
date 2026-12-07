import { ConfigService } from '@nestjs/config';
import { EnvironmentVariables } from '../config/env.validation';
import { buildAuthOptions } from './auth.options';

function configWith(
  values: Partial<EnvironmentVariables>,
): ConfigService<EnvironmentVariables, true> {
  const defaults = {
    APP_URL: 'http://localhost:3001/',
    JWT_ACCESS_TTL_SECONDS: 900,
    REFRESH_TOKEN_TTL_DAYS: 7,
    EMAIL_CONFIRMATION_TTL_HOURS: 24,
    PASSWORD_RESET_TTL_MINUTES: 60,
    NODE_ENV: 'development',
  };
  const merged = { ...defaults, ...values };
  return {
    get: (key: keyof EnvironmentVariables) => merged[key],
  } as unknown as ConfigService<EnvironmentVariables, true>;
}

describe('buildAuthOptions', () => {
  it('converte os TTLs configurados para milissegundos e remove barras finais da URL', () => {
    const options = buildAuthOptions(configWith({}));

    expect(options).toEqual({
      appUrl: 'http://localhost:3001',
      accessTokenTtlSeconds: 900,
      refreshTokenTtlMs: 7 * 24 * 60 * 60 * 1000,
      emailConfirmationTtlMs: 24 * 60 * 60 * 1000,
      passwordResetTtlMs: 60 * 60 * 1000,
      cookieSecure: false,
    });
  });

  it('marca cookies como Secure somente em produção', () => {
    expect(
      buildAuthOptions(configWith({ NODE_ENV: 'production' })).cookieSecure,
    ).toBe(true);
    expect(
      buildAuthOptions(configWith({ NODE_ENV: 'test' })).cookieSecure,
    ).toBe(false);
  });
});

import { ConfigService } from '@nestjs/config';
import { EnvironmentVariables } from '../config/env.validation';

export const AUTH_OPTIONS = Symbol('AUTH_OPTIONS');

export interface AuthOptions {
  appUrl: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlMs: number;
  emailConfirmationTtlMs: number;
  passwordResetTtlMs: number;
  cookieSecure: boolean;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export function buildAuthOptions(
  config: ConfigService<EnvironmentVariables, true>,
): AuthOptions {
  return {
    appUrl: config.get('APP_URL', { infer: true }).replace(/\/+$/, ''),
    accessTokenTtlSeconds: config.get('JWT_ACCESS_TTL_SECONDS', {
      infer: true,
    }),
    refreshTokenTtlMs:
      config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true }) * DAY_MS,
    emailConfirmationTtlMs:
      config.get('EMAIL_CONFIRMATION_TTL_HOURS', { infer: true }) * HOUR_MS,
    passwordResetTtlMs:
      config.get('PASSWORD_RESET_TTL_MINUTES', { infer: true }) * MINUTE_MS,
    cookieSecure: config.get('NODE_ENV', { infer: true }) === 'production',
  };
}

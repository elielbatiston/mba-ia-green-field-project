import { argon2id } from 'argon2';

/** OWASP minimum for Argon2id. */
export const ARGON2_OPTIONS = {
  type: argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export const ACTION_TOKEN_BYTES = 32;
/** Tokens are sent hex-encoded: two characters per byte. */
export const ACTION_TOKEN_LENGTH = ACTION_TOKEN_BYTES * 2;

/** Transactions repeated when a concurrent registration takes the same handle. */
export const REGISTRATION_HANDLE_RETRIES = 5;

export const REFRESH_COOKIE_NAME = 'refresh_token';

/** Name of the OpenAPI security scheme of the refresh cookie. */
export const REFRESH_COOKIE_SECURITY = 'refresh-cookie';

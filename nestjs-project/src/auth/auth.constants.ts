/** OWASP minimum Argon2id cost (TD-01). */
export const ARGON2_PARAMS = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export const REFRESH_COOKIE = {
  NAME: 'refresh_token',
  PATH: '/auth',
} as const;

export const TOKEN_TYPE = {
  ACCESS: 'access',
  REFRESH: 'refresh',
} as const;

export const TOKEN_CLEANUP = {
  JOB_NAME: 'auth-token-cleanup',
  RETENTION_MS: 7 * 24 * 60 * 60 * 1000,
} as const;

import { argon2id } from 'argon2';

/** OWASP minimum for Argon2id. */
export const ARGON2_OPTIONS = {
  type: argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export const ACTION_TOKEN_BYTES = 32;

/** Transactions repeated when a concurrent registration takes the same handle. */
export const REGISTRATION_HANDLE_RETRIES = 5;

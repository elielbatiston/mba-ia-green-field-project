import { config as loadDotenv } from 'dotenv';
import * as Joi from 'joi';
import { AuthEnv, authEnvFragment } from '../auth/auth.env';
import { JwtEnv, jwtEnvFragment } from '../auth/jwt/jwt.env';
import { ThrottleEnv, throttleEnvFragment } from '../auth/throttle.env';
import { DatabaseEnv, databaseEnvFragment } from '../database/database.env';
import { MailEnv, mailEnvFragment } from '../mail/mail.env';
import { AppEnv, appEnvFragment } from './app.env';

export type Env = AppEnv &
  DatabaseEnv &
  MailEnv &
  AuthEnv &
  JwtEnv &
  ThrottleEnv;

/** Composed schema: add each new namespace fragment here. */
const envSchema = Joi.object<Env>().keys({
  ...appEnvFragment,
  ...databaseEnvFragment,
  ...mailEnvFragment,
  ...authEnvFragment,
  ...jwtEnvFragment,
  ...throttleEnvFragment,
});

/**
 * Validates `source` once and returns the coerced, read-only env.
 * Throws a single error listing every invalid or missing key.
 */
export function loadEnv(
  source: Record<string, string | undefined> = process.env,
): Readonly<Env> {
  const result = envSchema.validate(source, {
    abortEarly: false,
    stripUnknown: true,
  });
  if (result.error) {
    // Keys and rule names only: Joi's error object holds every value, secrets
    // included, and some of its messages quote them.
    const problems = result.error.details.map(
      ({ context, type }) => `${context?.key} (${type})`,
    );
    throw new Error(
      `Invalid environment configuration: ${problems.join(', ')}`,
    );
  }
  return Object.freeze(result.value);
}

let cached: Readonly<Env> | undefined;

/**
 * Loads `.env` (without overriding variables already set), validates the
 * environment and memoizes the result. The only entry point to env values.
 */
export function getEnv(): Readonly<Env> {
  if (!cached) {
    loadDotenv();
    cached = loadEnv();
  }
  return cached;
}

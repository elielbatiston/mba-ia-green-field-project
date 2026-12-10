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
  const env = Joi.attempt(
    source,
    envSchema,
    'Invalid environment configuration:',
    { abortEarly: false, stripUnknown: true },
  );
  return Object.freeze(env);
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

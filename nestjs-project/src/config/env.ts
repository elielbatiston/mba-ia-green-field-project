import { config as loadDotenv } from 'dotenv';
import * as Joi from 'joi';
import { DatabaseEnv, databaseEnvFragment } from '../database/database.env';
import { AppEnv, appEnvFragment } from './app.env';

export type Env = AppEnv & DatabaseEnv;

/** Composed schema: add each new namespace fragment here. */
const envSchema = Joi.object<Env>().keys({
  ...appEnvFragment,
  ...databaseEnvFragment,
});

function deepFreeze<T extends object>(value: T): Readonly<T> {
  for (const child of Object.values(value)) {
    if (typeof child === 'object' && child !== null) {
      deepFreeze(child);
    }
  }
  return Object.freeze(value);
}

/**
 * Validates `source` once and returns the coerced, read-only env.
 * Throws a single error listing every invalid or missing key.
 */
export function loadEnv(
  source: Record<string, string | undefined> = process.env,
): Readonly<Env> {
  const result = envSchema.validate(source, {
    abortEarly: false,
    convert: true,
    allowUnknown: true,
    stripUnknown: true,
  });

  if (result.error) {
    const details = result.error.details.map((d) => d.message).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return deepFreeze(result.value);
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

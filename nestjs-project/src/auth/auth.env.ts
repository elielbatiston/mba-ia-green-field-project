import * as Joi from 'joi';

export interface AuthEnv {
  AUTH_CONFIRMATION_TOKEN_TTL: number;
  AUTH_RESET_TOKEN_TTL: number;
}

/** Joi fragment for the `auth` namespace (prefix `AUTH_`), TTLs in seconds. */
export const authEnvFragment: Joi.SchemaMap<AuthEnv> = {
  AUTH_CONFIRMATION_TOKEN_TTL: Joi.number().integer().positive().default(86400),
  AUTH_RESET_TOKEN_TTL: Joi.number().integer().positive().default(3600),
};

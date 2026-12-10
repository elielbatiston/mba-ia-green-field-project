import * as Joi from 'joi';

export interface JwtEnv {
  JWT_ACCESS_SECRET: string;
  JWT_REFRESH_SECRET: string;
  JWT_ACCESS_TTL: number;
  JWT_REFRESH_TTL: number;
}

/** Joi fragment for the `jwt` namespace (prefix `JWT_`), TTLs in seconds. */
export const jwtEnvFragment: Joi.SchemaMap<JwtEnv> = {
  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  // Distinct secrets: a refresh token never verifies as an access token (TD-27).
  JWT_REFRESH_SECRET: Joi.string()
    .min(32)
    .invalid(Joi.ref('JWT_ACCESS_SECRET'))
    .required(),
  JWT_ACCESS_TTL: Joi.number().integer().positive().default(900),
  JWT_REFRESH_TTL: Joi.number().integer().positive().default(604800),
};

import * as Joi from 'joi';

export interface ThrottleEnv {
  THROTTLE_TTL_MS: number;
  THROTTLE_LIMIT: number;
  THROTTLE_STRICT_LIMIT: number;
}

/** Joi fragment for the `throttle` namespace (prefix `THROTTLE_`). */
export const throttleEnvFragment: Joi.SchemaMap<ThrottleEnv> = {
  THROTTLE_TTL_MS: Joi.number().integer().positive().default(60000),
  THROTTLE_LIMIT: Joi.number().integer().positive().default(10),
  THROTTLE_STRICT_LIMIT: Joi.number().integer().positive().default(5),
};

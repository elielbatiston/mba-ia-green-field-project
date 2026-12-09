import * as Joi from 'joi';

export interface AppEnv {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
}

/** Joi fragment for the `app` namespace (platform names stay unprefixed). */
export const appEnvFragment: Joi.SchemaMap<AppEnv> = {
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().port().default(3000),
};

import * as Joi from 'joi';

export interface AppEnv {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  APP_FRONTEND_URL: string;
}

/** Joi fragment for the `app` namespace (platform names stay unprefixed). */
export const appEnvFragment: Joi.SchemaMap<AppEnv> = {
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().port().default(3000),
  APP_FRONTEND_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .required(),
};

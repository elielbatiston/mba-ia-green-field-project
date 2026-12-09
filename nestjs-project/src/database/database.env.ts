import * as Joi from 'joi';

export interface DatabaseEnv {
  DB_HOST: string;
  DB_PORT: number;
  DB_USERNAME: string;
  DB_PASSWORD: string;
  DB_DATABASE: string;
}

/** Joi fragment for the `database` namespace (prefix `DB_`). */
export const databaseEnvFragment: Joi.SchemaMap<DatabaseEnv> = {
  DB_HOST: Joi.string().hostname().required(),
  DB_PORT: Joi.number().port().default(5432),
  DB_USERNAME: Joi.string().required(),
  DB_PASSWORD: Joi.string().required(),
  DB_DATABASE: Joi.string().required(),
};

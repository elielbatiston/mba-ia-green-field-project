import * as Joi from 'joi';

export interface MailEnv {
  MAIL_HOST: string;
  MAIL_PORT: number;
  MAIL_FROM: string;
  MAIL_USER?: string;
  MAIL_PASSWORD?: string;
  MAIL_SECURE: boolean;
}

/** Joi fragment for the `mail` namespace (prefix `MAIL_`). */
export const mailEnvFragment: Joi.SchemaMap<MailEnv> = {
  MAIL_HOST: Joi.string().hostname().required(),
  MAIL_PORT: Joi.number().port().default(1025),
  MAIL_FROM: Joi.string().required(),
  MAIL_USER: Joi.string().allow('').optional(),
  MAIL_PASSWORD: Joi.string().allow('').optional(),
  MAIL_SECURE: Joi.boolean().default(false),
};

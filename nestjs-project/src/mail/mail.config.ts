import { registerAs } from '@nestjs/config';
import { getEnv } from '../config/env';

export default registerAs('mail', () => {
  const env = getEnv();
  return {
    host: env.MAIL_HOST,
    port: env.MAIL_PORT,
    from: env.MAIL_FROM,
    user: env.MAIL_USER,
    password: env.MAIL_PASSWORD,
    secure: env.MAIL_SECURE,
  };
});

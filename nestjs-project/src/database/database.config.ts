import { registerAs } from '@nestjs/config';
import { getEnv } from '../config/env';

export default registerAs('database', () => {
  const env = getEnv();
  return {
    host: env.DB_HOST,
    port: env.DB_PORT,
    username: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    database: env.DB_DATABASE,
  };
});

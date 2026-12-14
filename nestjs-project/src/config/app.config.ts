import { registerAs } from '@nestjs/config';
import { getEnv } from './env';

export default registerAs('app', () => {
  const env = getEnv();
  return {
    nodeEnv: env.NODE_ENV,
    port: env.PORT,
    frontendUrl: env.APP_FRONTEND_URL,
  };
});

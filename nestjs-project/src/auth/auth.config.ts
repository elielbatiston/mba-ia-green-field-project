import { registerAs } from '@nestjs/config';
import { getEnv } from '../config/env';

export default registerAs('auth', () => {
  const env = getEnv();
  return {
    confirmationTokenTtl: env.AUTH_CONFIRMATION_TOKEN_TTL,
    resetTokenTtl: env.AUTH_RESET_TOKEN_TTL,
    refreshGraceTtl: env.AUTH_REFRESH_GRACE_TTL,
  };
});

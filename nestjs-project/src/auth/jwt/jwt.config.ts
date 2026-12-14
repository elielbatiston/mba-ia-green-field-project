import { registerAs } from '@nestjs/config';
import { getEnv } from '../../config/env';

export default registerAs('jwt', () => {
  const env = getEnv();
  return {
    accessSecret: env.JWT_ACCESS_SECRET,
    refreshSecret: env.JWT_REFRESH_SECRET,
    accessTtl: env.JWT_ACCESS_TTL,
    refreshTtl: env.JWT_REFRESH_TTL,
  };
});

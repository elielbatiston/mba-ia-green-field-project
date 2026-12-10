import { registerAs } from '@nestjs/config';
import { getEnv } from '../config/env';

export default registerAs('throttle', () => {
  const env = getEnv();
  return {
    ttlMs: env.THROTTLE_TTL_MS,
    limit: env.THROTTLE_LIMIT,
    strictLimit: env.THROTTLE_STRICT_LIMIT,
  };
});

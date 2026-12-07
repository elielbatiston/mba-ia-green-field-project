/** Nome do cookie httpOnly que carrega o refresh token. */
export const REFRESH_COOKIE_NAME = 'refresh_token';

/** Caminho do cookie: restrito às rotas de auth (prefixo global `api`). */
export const REFRESH_COOKIE_PATH = '/api/auth';

/** Limites por rota sensível (por IP, janela de 60s). */
export const RATE_LIMITS = {
  register: { limit: 5, ttl: 60_000 },
  login: { limit: 10, ttl: 60_000 },
  confirmEmail: { limit: 10, ttl: 60_000 },
  resendConfirmation: { limit: 5, ttl: 60_000 },
  forgotPassword: { limit: 5, ttl: 60_000 },
  resetPassword: { limit: 10, ttl: 60_000 },
  refresh: { limit: 30, ttl: 60_000 },
} as const;

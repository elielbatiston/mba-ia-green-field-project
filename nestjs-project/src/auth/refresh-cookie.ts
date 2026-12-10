import type { CookieOptions, Response } from 'express';
import { REFRESH_COOKIE } from './auth.constants';

const baseOptions = (nodeEnv: string): CookieOptions => ({
  httpOnly: true,
  sameSite: 'strict',
  path: REFRESH_COOKIE.PATH,
  secure: nodeEnv === 'production',
});

export function setRefreshCookie(
  response: Response,
  token: string,
  { nodeEnv, ttlSeconds }: { nodeEnv: string; ttlSeconds: number },
): void {
  response.cookie(REFRESH_COOKIE.NAME, token, {
    ...baseOptions(nodeEnv),
    maxAge: ttlSeconds * 1000,
  });
}

export function clearRefreshCookie(response: Response, nodeEnv: string): void {
  response.clearCookie(REFRESH_COOKIE.NAME, baseOptions(nodeEnv));
}

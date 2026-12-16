import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';
import appConfig from '../config/app.config';
import { REFRESH_COOKIE_NAME } from './auth.constants';
import jwtConfig from './jwt/jwt.config';

const BASE_OPTIONS = {
  httpOnly: true,
  sameSite: 'strict',
  path: '/auth',
} as const satisfies CookieOptions;

function setCookieHeader(verb: 'Sets' | 'Clears') {
  const { sameSite, path } = BASE_OPTIONS;
  const sameSiteValue = sameSite.charAt(0).toUpperCase() + sameSite.slice(1);
  return {
    'Set-Cookie': {
      description: `${verb} the \`${REFRESH_COOKIE_NAME}\` cookie (\`HttpOnly\`, \`SameSite=${sameSiteValue}\`, \`Path=${path}\`)`,
      schema: { type: 'string' as const },
    },
  };
}

/** OpenAPI `headers` of the responses that set or clear the cookie. */
export const SETS_REFRESH_COOKIE = setCookieHeader('Sets');
export const CLEARS_REFRESH_COOKIE = setCookieHeader('Clears');

/** The cookie that carries the refresh token, sent back only to `/auth`. */
@Injectable()
export class RefreshCookie {
  private readonly options: CookieOptions;

  constructor(
    @Inject(appConfig.KEY)
    app: ConfigType<typeof appConfig>,
    @Inject(jwtConfig.KEY)
    private readonly jwt: ConfigType<typeof jwtConfig>,
  ) {
    this.options = {
      ...BASE_OPTIONS,
      secure: app.nodeEnv === 'production',
    };
  }

  read(request: Request): string | undefined {
    const cookies = request.cookies as Record<string, unknown>;
    const value = cookies[REFRESH_COOKIE_NAME];
    // cookie-parser turns a `j:` value into an object.
    return typeof value === 'string' ? value : undefined;
  }

  set(response: Response, token: string): void {
    response.cookie(REFRESH_COOKIE_NAME, token, {
      ...this.options,
      maxAge: this.jwt.refreshTtl * 1000,
    });
  }

  clear(response: Response): void {
    response.clearCookie(REFRESH_COOKIE_NAME, this.options);
  }
}

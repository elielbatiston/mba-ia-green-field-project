import { Test } from '@nestjs/testing';
import type { Response } from 'express';
import appConfig from '../config/app.config';
import jwtConfig from './jwt/jwt.config';
import { RefreshCookie } from './refresh-cookie';

describe('RefreshCookie', () => {
  const build = async (nodeEnv: string): Promise<RefreshCookie> => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        RefreshCookie,
        { provide: appConfig.KEY, useValue: { nodeEnv } },
        { provide: jwtConfig.KEY, useValue: { refreshTtl: 60 } },
      ],
    }).compile();
    return moduleRef.get(RefreshCookie);
  };

  it.each([
    ['production', true],
    ['development', false],
  ])('should use secure=%s in %s', async (nodeEnv, secure) => {
    const response = { cookie: jest.fn(), clearCookie: jest.fn() };
    const cookie = await build(nodeEnv);

    cookie.set(response as unknown as Response, 'token');
    cookie.clear(response as unknown as Response);

    expect(response.cookie).toHaveBeenCalledWith(
      'refresh_token',
      'token',
      expect.objectContaining({ secure, maxAge: 60_000 }),
    );
    expect(response.clearCookie).toHaveBeenCalledWith(
      'refresh_token',
      expect.objectContaining({ secure }),
    );
  });
});

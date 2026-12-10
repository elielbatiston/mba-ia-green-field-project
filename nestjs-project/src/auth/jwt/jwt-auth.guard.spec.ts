import { ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AccessTokenService } from './access-token.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { InvalidAccessTokenException } from './jwt.errors';

describe('JwtAuthGuard', () => {
  const jwt = new JwtService({
    secret: 'test-access-secret-0000000000000000',
    signOptions: { expiresIn: 900 },
  });
  const accessTokens = new AccessTokenService(jwt);
  const guard = new JwtAuthGuard(accessTokens);

  const contextFor = (authorization?: string) => {
    const request: { headers: object; user?: unknown } = {
      headers: { authorization },
    };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { context, request };
  };

  const rejectionOf = async (authorization?: string) => {
    const error: unknown = await guard
      .canActivate(contextFor(authorization).context)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(InvalidAccessTokenException);
    return error as InvalidAccessTokenException;
  };

  it.each([undefined, 'Basic abc', 'Bearer', 'Bearer a b'])(
    'should reject the header %p without an error attribute',
    async (header) => {
      const error = await rejectionOf(header);

      expect(error.headers).toBeUndefined();
    },
  );

  it('should flag an expired token as invalid_token', async () => {
    const expired = await jwt.signAsync(
      { sub: 'id', typ: 'access' },
      { expiresIn: -10 },
    );

    const error = await rejectionOf(`Bearer ${expired}`);

    expect(error.headers).toEqual({
      'WWW-Authenticate': 'Bearer error="invalid_token"',
    });
  });

  it('should flag a garbage token as invalid_token', async () => {
    const error = await rejectionOf('Bearer garbage');

    expect(error.headers).toEqual({
      'WWW-Authenticate': 'Bearer error="invalid_token"',
    });
  });

  it('should set request.user for a valid token', async () => {
    const token = await accessTokens.sign('user-id');
    const { context, request } = contextFor(`Bearer ${token}`);

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toEqual({ id: 'user-id' });
  });
});

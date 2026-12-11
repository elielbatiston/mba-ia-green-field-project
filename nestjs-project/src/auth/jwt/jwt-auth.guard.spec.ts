import { ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { AccessTokenService } from './access-token.service';
import type { AuthenticatedRequest } from './authenticated-user';
import { JwtAuthGuard } from './jwt-auth.guard';
import { JwtAuthModule } from './jwt-auth.module';

function createContext(authorization?: string) {
  const request = { headers: { authorization } } as AuthenticatedRequest;
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { request, context };
}

describe('JwtAuthGuard', () => {
  let moduleRef: TestingModule;
  let guard: JwtAuthGuard;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [JwtAuthModule],
    }).compile();
    guard = moduleRef.get(JwtAuthGuard);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it.each([
    ['a missing header', undefined],
    ['a non-Bearer scheme', 'Basic dXNlcjpwYXNz'],
  ])('should reject %s without an error attribute', async (_case, header) => {
    const { context } = createContext(header);

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      code: 'INVALID_ACCESS_TOKEN',
      headers: undefined,
    });
  });

  const signExpired = () =>
    moduleRef
      .get(JwtService)
      .signAsync({ sub: 'user-1', typ: 'access' }, { expiresIn: -1 });

  it.each([
    ['an expired', signExpired],
    ['a garbage', () => Promise.resolve('not-a-jwt')],
  ])('should reject %s token as invalid_token', async (_case, createToken) => {
    const { context } = createContext(`Bearer ${await createToken()}`);

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      code: 'INVALID_ACCESS_TOKEN',
      headers: { 'WWW-Authenticate': 'Bearer error="invalid_token"' },
    });
  });

  it('should set request.user for a valid token', async () => {
    const token = await moduleRef.get(AccessTokenService).sign('user-1');
    const { request, context } = createContext(`Bearer ${token}`);

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toEqual({ id: 'user-1' });
  });
});

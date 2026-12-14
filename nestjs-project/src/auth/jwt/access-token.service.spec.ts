import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { AccessTokenService } from './access-token.service';
import { JwtAuthModule } from './jwt-auth.module';
import jwtConfig from './jwt.config';

const testConfig = {
  accessSecret: 'a'.repeat(32),
  refreshSecret: 'r'.repeat(32),
  accessTtl: 900,
  refreshTtl: 604800,
};

describe('AccessTokenService', () => {
  let moduleRef: TestingModule;
  let service: AccessTokenService;
  let jwtService: JwtService;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({ imports: [JwtAuthModule] })
      .overrideProvider(jwtConfig.KEY)
      .useValue(testConfig)
      .compile();
    service = moduleRef.get(AccessTokenService);
    jwtService = moduleRef.get(JwtService);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('should sign sub, jti and typ access, expiring after 900 seconds', async () => {
    const token = await service.sign('user-1');

    const payload = await service.verify(token);

    expect(payload).toMatchObject({ sub: 'user-1', typ: 'access' });
    expect(payload.jti).toEqual(expect.any(String));
    expect(payload.exp - payload.iat).toBe(900);
  });

  it('should sign different tokens for the same user in the same second', async () => {
    // Freezes `iat`; fake timers would stall the async signing.
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_767_225_600_000);

    const first = await service.sign('user-1');
    const second = await service.sign('user-1');
    now.mockRestore();

    expect(first).not.toBe(second);
  });

  it('should reject a token signed with the refresh secret', async () => {
    const token = await jwtService.signAsync(
      { sub: 'user-1', typ: 'access' },
      { secret: testConfig.refreshSecret },
    );

    await expect(service.verify(token)).rejects.toMatchObject({
      code: 'INVALID_ACCESS_TOKEN',
    });
  });

  it('should reject a token whose typ is refresh', async () => {
    const token = await jwtService.signAsync({ sub: 'user-1', typ: 'refresh' });

    await expect(service.verify(token)).rejects.toMatchObject({
      code: 'INVALID_ACCESS_TOKEN',
    });
  });
});

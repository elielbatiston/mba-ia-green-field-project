import { JwtService } from '@nestjs/jwt';
import { AccessTokenService } from './access-token.service';

describe('AccessTokenService', () => {
  const secret = 'test-access-secret-0000000000000000';
  const jwt = new JwtService({ secret, signOptions: { expiresIn: 900 } });
  const service = new AccessTokenService(jwt);

  it('should sign sub and typ with a 15-minute lifetime', async () => {
    const token = await service.sign('user-id');

    const payload = jwt.decode<{
      sub: string;
      typ: string;
      iat: number;
      exp: number;
    }>(token);

    expect(payload).toMatchObject({ sub: 'user-id', typ: 'access' });
    expect(payload.exp - payload.iat).toBe(900);
  });

  it('should reject a token signed with another secret', async () => {
    const token = await jwt.signAsync(
      { sub: 'user-id', typ: 'access' },
      { secret: 'another-secret-00000000000000000000' },
    );

    await expect(service.verify(token)).rejects.toThrow('invalid signature');
  });

  it('should reject a token whose typ is not access', async () => {
    const token = await jwt.signAsync({ sub: 'user-id', typ: 'refresh' });

    await expect(service.verify(token)).rejects.toThrow('Not an access token');
  });
});

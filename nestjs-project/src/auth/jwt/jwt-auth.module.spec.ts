import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { AccessTokenService } from './access-token.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { JwtAuthModule } from './jwt-auth.module';

describe('JwtAuthModule', () => {
  it('should compile with the jwt namespace', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtAuthModule],
    }).compile();

    expect(moduleRef.get(JwtService)).toBeDefined();
    expect(moduleRef.get(AccessTokenService)).toBeDefined();
    expect(moduleRef.get(JwtAuthGuard)).toBeDefined();
    await moduleRef.close();
  });
});

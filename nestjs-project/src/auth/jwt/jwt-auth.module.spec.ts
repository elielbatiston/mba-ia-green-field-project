import { Test } from '@nestjs/testing';
import { AccessTokenService } from './access-token.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { JwtAuthModule } from './jwt-auth.module';

describe('JwtAuthModule', () => {
  it('should compile with the jwt namespace', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtAuthModule],
    }).compile();

    expect(moduleRef.get(AccessTokenService)).toBeInstanceOf(
      AccessTokenService,
    );
    expect(moduleRef.get(JwtAuthGuard)).toBeInstanceOf(JwtAuthGuard);
    await moduleRef.close();
  });
});

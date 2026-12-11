import { compileWithDatabase } from '../../test/utils/compile-with-database';
import { ActionTokensService } from './action-tokens.service';
import { AuthModule } from './auth.module';
import { PasswordHasherService } from './password-hasher.service';

describe('AuthModule (integration)', () => {
  it('should compile and provide its services', async () => {
    const moduleRef = await compileWithDatabase(AuthModule);

    expect(moduleRef.get(ActionTokensService)).toBeInstanceOf(
      ActionTokensService,
    );
    expect(moduleRef.get(PasswordHasherService)).toBeInstanceOf(
      PasswordHasherService,
    );
    await moduleRef.close();
  });
});

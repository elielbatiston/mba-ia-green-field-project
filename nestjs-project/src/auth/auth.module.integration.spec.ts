import { EventEmitterModule } from '@nestjs/event-emitter';
import { getOptionsToken } from '@nestjs/throttler';
import { compileWithDatabase } from '../../test/utils/compile-with-database';
import { ActionTokensService } from './action-tokens.service';
import { AuthController } from './auth.controller';
import { AuthModule } from './auth.module';
import { EmailConfirmationService } from './email-confirmation.service';
import { PasswordHasherService } from './password-hasher.service';
import { PasswordResetService } from './password-reset.service';
import { RefreshTokensService } from './refresh-tokens.service';
import { RegistrationService } from './registration.service';
import { SessionService } from './session.service';

describe('AuthModule (integration)', () => {
  it('should compile and provide its services', async () => {
    const moduleRef = await compileWithDatabase(
      EventEmitterModule.forRoot(),
      AuthModule,
    );

    expect(moduleRef.get(ActionTokensService)).toBeInstanceOf(
      ActionTokensService,
    );
    expect(moduleRef.get(PasswordHasherService)).toBeInstanceOf(
      PasswordHasherService,
    );
    expect(moduleRef.get(RefreshTokensService)).toBeInstanceOf(
      RefreshTokensService,
    );
    expect(moduleRef.get(RegistrationService)).toBeInstanceOf(
      RegistrationService,
    );
    expect(moduleRef.get(EmailConfirmationService)).toBeInstanceOf(
      EmailConfirmationService,
    );
    expect(moduleRef.get(SessionService)).toBeInstanceOf(SessionService);
    expect(moduleRef.get(PasswordResetService)).toBeInstanceOf(
      PasswordResetService,
    );
    expect(moduleRef.get(AuthController)).toBeInstanceOf(AuthController);
    expect(moduleRef.get(getOptionsToken(), { strict: false })).toEqual([
      expect.objectContaining({ name: 'default', ttl: 60000 }),
      expect.objectContaining({ name: 'strict', ttl: 60000 }),
    ]);
    await moduleRef.close();
  });
});

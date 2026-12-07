import { JwtService } from '@nestjs/jwt';
import { AuthOptions } from '../../src/auth/auth.options';
import { AccountMailer } from '../../src/auth/services/account-mailer.service';
import { AccountRecoveryService } from '../../src/auth/services/account-recovery.service';
import { ActionTokenService } from '../../src/auth/services/action-token.service';
import { PasswordHasher } from '../../src/auth/services/password-hasher.service';
import { ProfileService } from '../../src/auth/services/profile.service';
import { RegistrationService } from '../../src/auth/services/registration.service';
import { SessionService } from '../../src/auth/services/session.service';
import { FakeClock, FakeMailSender } from './fakes';
import {
  InMemoryActionTokensRepository,
  InMemoryChannelsRepository,
  InMemoryDatabase,
  InMemoryRefreshTokensRepository,
  InMemoryUsersRepository,
} from './in-memory-repositories';

export const UNIT_JWT_SECRET = 'unit-test-access-secret-with-32-plus-chars';

export const UNIT_AUTH_OPTIONS: AuthOptions = {
  appUrl: 'http://localhost:3001',
  accessTokenTtlSeconds: 900,
  refreshTokenTtlMs: 7 * 24 * 60 * 60 * 1000,
  emailConfirmationTtlMs: 24 * 60 * 60 * 1000,
  passwordResetTtlMs: 60 * 60 * 1000,
  cookieSecure: false,
};

/** Monta os serviços reais de autenticação sobre repositórios e fakes em memória. */
export function createAuthFixtures() {
  const db = new InMemoryDatabase();
  const clock = new FakeClock();
  const mail = new FakeMailSender();
  const users = new InMemoryUsersRepository(db);
  const channels = new InMemoryChannelsRepository(db);
  const actionTokensRepository = new InMemoryActionTokensRepository(db);
  const refreshTokens = new InMemoryRefreshTokensRepository(db);
  const passwordHasher = new PasswordHasher();
  const jwt = new JwtService({
    secret: UNIT_JWT_SECRET,
    signOptions: { algorithm: 'HS256' },
  });
  const actionTokens = new ActionTokenService(actionTokensRepository, clock);
  const mailer = new AccountMailer(mail, UNIT_AUTH_OPTIONS);

  const registration = new RegistrationService(
    users,
    channels,
    passwordHasher,
    actionTokens,
    mailer,
    UNIT_AUTH_OPTIONS,
    clock,
  );
  const session = new SessionService(
    users,
    refreshTokens,
    passwordHasher,
    jwt,
    UNIT_AUTH_OPTIONS,
    clock,
  );
  const recovery = new AccountRecoveryService(
    users,
    refreshTokens,
    actionTokens,
    passwordHasher,
    mailer,
    UNIT_AUTH_OPTIONS,
    clock,
  );
  const profile = new ProfileService(users, channels);

  return {
    db,
    clock,
    mail,
    users,
    channels,
    actionTokens,
    actionTokensRepository,
    refreshTokens,
    passwordHasher,
    jwt,
    mailer,
    registration,
    session,
    recovery,
    profile,
  };
}

export type AuthFixtures = ReturnType<typeof createAuthFixtures>;

import { Inject, Injectable } from '@nestjs/common';
import { type Clock, CLOCK } from '../../common/clock/clock';
import { normalizeEmail } from '../../users/normalize-email';
import {
  USERS_REPOSITORY,
  type UsersRepository,
} from '../../users/users.repository';
import { InvalidActionTokenError } from '../auth.errors';
import { AUTH_OPTIONS, type AuthOptions } from '../auth.options';
import { ActionTokenType } from '../entities/user-action-token.entity';
import {
  REFRESH_TOKENS_REPOSITORY,
  type RefreshTokensRepository,
} from '../repositories/refresh-tokens.repository';
import { AccountMailer } from './account-mailer.service';
import { ActionTokenService } from './action-token.service';
import { PasswordHasher } from './password-hasher.service';

/**
 * Fluxos de confirmação de e-mail e recuperação de senha.
 * Os métodos que recebem e-mail não revelam se a conta existe.
 */
@Injectable()
export class AccountRecoveryService {
  constructor(
    @Inject(USERS_REPOSITORY) private readonly users: UsersRepository,
    @Inject(REFRESH_TOKENS_REPOSITORY)
    private readonly refreshTokens: RefreshTokensRepository,
    private readonly actionTokens: ActionTokenService,
    private readonly passwordHasher: PasswordHasher,
    private readonly mailer: AccountMailer,
    @Inject(AUTH_OPTIONS) private readonly options: AuthOptions,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async confirmEmail(rawToken: string): Promise<void> {
    const userId = await this.actionTokens.consume(
      rawToken,
      ActionTokenType.EMAIL_CONFIRMATION,
    );

    const user = await this.users.findById(userId);
    if (!user) {
      throw new InvalidActionTokenError();
    }

    user.confirmEmail(this.clock.now());
    await this.users.save(user);
  }

  async resendEmailConfirmation(email: string): Promise<void> {
    const user = await this.users.findByEmail(normalizeEmail(email));
    if (!user || user.isEmailConfirmed) {
      return;
    }

    const token = await this.actionTokens.issue({
      userId: user.id,
      type: ActionTokenType.EMAIL_CONFIRMATION,
      ttlMs: this.options.emailConfirmationTtlMs,
    });
    await this.mailer.sendEmailConfirmation(user.email, token);
  }

  async requestPasswordReset(email: string): Promise<void> {
    const user = await this.users.findByEmail(normalizeEmail(email));
    if (!user || !user.isEmailConfirmed) {
      return;
    }

    const token = await this.actionTokens.issue({
      userId: user.id,
      type: ActionTokenType.PASSWORD_RESET,
      ttlMs: this.options.passwordResetTtlMs,
    });
    await this.mailer.sendPasswordReset(user.email, token);
  }

  /** Define a nova senha, consome o token e encerra todas as sessões ativas. */
  async resetPassword(rawToken: string, newPassword: string): Promise<void> {
    const userId = await this.actionTokens.consume(
      rawToken,
      ActionTokenType.PASSWORD_RESET,
    );

    const user = await this.users.findById(userId);
    if (!user) {
      throw new InvalidActionTokenError();
    }

    const now = this.clock.now();
    user.changePasswordHash(await this.passwordHasher.hash(newPassword), now);
    await this.users.save(user);
    await this.refreshTokens.revokeAllForUser(user.id, now);
  }
}

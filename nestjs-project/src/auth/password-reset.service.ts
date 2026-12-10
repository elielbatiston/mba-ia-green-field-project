import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { MailService } from '../mail/mail.service';
import { UsersService } from '../users/users.service';
import { ActionTokensService } from './action-tokens.service';
import { InvalidOrExpiredTokenException } from './auth.errors';
import { UserActionTokenType } from './entities/user-action-token.entity';
import { PasswordHasherService } from './password-hasher.service';
import { RefreshTokensService } from './refresh-tokens.service';

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly users: UsersService,
    private readonly actionTokens: ActionTokensService,
    private readonly refreshTokens: RefreshTokensService,
    private readonly hasher: PasswordHasherService,
    private readonly mail: MailService,
  ) {}

  /** Resolves the same way for any email: it must not reveal accounts. */
  async requestReset(email: string): Promise<void> {
    const user = await this.users.findByEmail(email);
    if (!user) {
      return;
    }

    const token = await this.dataSource.transaction((manager) =>
      this.actionTokens.issue(
        manager,
        user.id,
        UserActionTokenType.PASSWORD_RESET,
      ),
    );
    try {
      await this.mail.sendPasswordReset(user.email, token);
    } catch (error) {
      const code = (error as { code?: string }).code ?? 'unknown';
      this.logger.warn(
        `Password reset email not sent to user ${user.id} (${code})`,
      );
    }
  }

  async reset(token: string, password: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const userId = await this.actionTokens.consume(
        manager,
        token,
        UserActionTokenType.PASSWORD_RESET,
      );
      if (!userId) {
        throw new InvalidOrExpiredTokenException();
      }
      const passwordHash = await this.hasher.hash(password);
      await this.users.updatePasswordHash(manager, userId, passwordHash);
      // The emailed link proves the user owns the address (TD-19).
      await this.users.markEmailConfirmed(manager, userId);
      await this.refreshTokens.revokeAllForUser(manager, userId);
    });
  }
}

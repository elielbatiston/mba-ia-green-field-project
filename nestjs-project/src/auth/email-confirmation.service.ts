import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { MailService } from '../mail/mail.service';
import { UsersService } from '../users/users.service';
import { ActionTokensService } from './action-tokens.service';
import { InvalidOrExpiredTokenException } from './auth.errors';
import { UserActionTokenType } from './entities/user-action-token.entity';

@Injectable()
export class EmailConfirmationService {
  private readonly logger = new Logger(EmailConfirmationService.name);

  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly users: UsersService,
    private readonly actionTokens: ActionTokensService,
    private readonly mail: MailService,
  ) {}

  async confirm(token: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const userId = await this.actionTokens.consume(
        manager,
        token,
        UserActionTokenType.EMAIL_CONFIRMATION,
      );
      if (!userId) {
        throw new InvalidOrExpiredTokenException();
      }
      await this.users.markEmailConfirmed(manager, userId);
    });
  }

  /** Resolves the same way for any email: it must not reveal accounts. */
  async resend(email: string): Promise<void> {
    const user = await this.users.findByEmail(email);
    if (!user || user.emailConfirmedAt) {
      return;
    }

    const token = await this.dataSource.transaction((manager) =>
      this.actionTokens.issue(
        manager,
        user.id,
        UserActionTokenType.EMAIL_CONFIRMATION,
      ),
    );
    try {
      await this.mail.sendEmailConfirmation(user.email, token);
    } catch (error) {
      const code = (error as { code?: string }).code ?? 'unknown';
      this.logger.warn(
        `Confirmation email not sent to user ${user.id} (${code})`,
      );
    }
  }
}

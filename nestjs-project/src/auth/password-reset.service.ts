import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource } from 'typeorm';
import { UsersService } from '../users/users.service';
import { ActionTokensService } from './action-tokens.service';
import { UserActionTokenType } from './entities/user-action-token.entity';
import {
  AUTH_MAIL_EVENTS,
  PasswordResetRequestedEvent,
} from './events/auth-mail.events';
import { InvalidOrExpiredTokenException } from './invalid-or-expired-token.exception';
import { PasswordHasherService } from './password-hasher.service';
import { RefreshTokensService } from './refresh-tokens.service';

@Injectable()
export class PasswordResetService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly usersService: UsersService,
    private readonly actionTokensService: ActionTokensService,
    private readonly passwordHasher: PasswordHasherService,
    private readonly refreshTokensService: RefreshTokensService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /** Silent for an unknown email, so accounts cannot be probed. */
  async requestReset(email: string): Promise<void> {
    const user = await this.usersService.findByEmail(email);
    if (!user) {
      return;
    }
    const token = await this.dataSource.transaction((manager) =>
      this.actionTokensService.issue(
        manager,
        user.id,
        UserActionTokenType.PASSWORD_RESET,
      ),
    );

    // Published after the commit; the email is sent without being awaited.
    this.eventEmitter.emit(
      AUTH_MAIL_EVENTS.passwordResetRequested,
      new PasswordResetRequestedEvent(user.id, user.email, token),
    );
  }

  /**
   * Sets the new password and ends every session. Receiving the token proves
   * ownership of the address, so it is confirmed too.
   */
  async reset(token: string, password: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const userId = await this.actionTokensService.consume(
        manager,
        token,
        UserActionTokenType.PASSWORD_RESET,
      );
      if (!userId) {
        throw new InvalidOrExpiredTokenException();
      }
      await this.usersService.updatePasswordHash(
        manager,
        userId,
        await this.passwordHasher.hash(password),
      );
      await this.usersService.markEmailConfirmed(manager, userId);
      await this.refreshTokensService.revokeAllForUser(manager, userId);
    });
  }
}

import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource } from 'typeorm';
import { UsersService } from '../users/users.service';
import { ActionTokensService } from './action-tokens.service';
import { UserActionTokenType } from './entities/user-action-token.entity';
import {
  AUTH_MAIL_EVENTS,
  ConfirmationRequestedEvent,
} from './events/auth-mail.events';
import { InvalidOrExpiredTokenException } from './invalid-or-expired-token.exception';

@Injectable()
export class EmailConfirmationService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly usersService: UsersService,
    private readonly actionTokensService: ActionTokensService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async confirm(token: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const userId = await this.actionTokensService.consume(
        manager,
        token,
        UserActionTokenType.EMAIL_CONFIRMATION,
      );
      if (!userId) {
        throw new InvalidOrExpiredTokenException();
      }
      await this.usersService.markEmailConfirmed(manager, userId);
    });
  }

  /** Silent when there is nothing to send, so accounts cannot be probed. */
  async resend(email: string): Promise<void> {
    const user = await this.usersService.findByEmail(email);
    if (!user || user.emailConfirmedAt) {
      return;
    }
    const token = await this.dataSource.transaction((manager) =>
      this.actionTokensService.issue(
        manager,
        user.id,
        UserActionTokenType.EMAIL_CONFIRMATION,
      ),
    );

    // Published after the commit; the email is sent without being awaited.
    this.eventEmitter.emit(
      AUTH_MAIL_EVENTS.confirmationRequested,
      new ConfirmationRequestedEvent(user.id, user.email, token),
    );
  }
}

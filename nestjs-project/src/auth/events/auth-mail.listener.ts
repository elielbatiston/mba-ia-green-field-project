import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { MailService } from '../../mail/mail.service';
import {
  AUTH_MAIL_EVENTS,
  ConfirmationRequestedEvent,
  PasswordResetRequestedEvent,
} from './auth-mail.events';

@Injectable()
export class AuthMailListener {
  private readonly logger = new Logger(AuthMailListener.name);

  constructor(private readonly mailService: MailService) {}

  @OnEvent(AUTH_MAIL_EVENTS.confirmationRequested, { async: true })
  async onConfirmationRequested({
    userId,
    email,
    rawToken,
  }: ConfirmationRequestedEvent): Promise<void> {
    await this.deliver('confirmation', userId, () =>
      this.mailService.sendEmailConfirmation(email, rawToken),
    );
  }

  @OnEvent(AUTH_MAIL_EVENTS.passwordResetRequested, { async: true })
  async onPasswordResetRequested({
    userId,
    email,
    rawToken,
  }: PasswordResetRequestedEvent): Promise<void> {
    await this.deliver('password reset', userId, () =>
      this.mailService.sendPasswordReset(email, rawToken),
    );
  }

  private async deliver(
    kind: string,
    userId: string,
    send: () => Promise<void>,
  ): Promise<void> {
    try {
      await send();
    } catch (error) {
      // Only the error code: SMTP messages can quote the recipient address.
      const { code = 'unknown' } = error as { code?: string };
      this.logger.warn(
        `Failed to send ${kind} email for user ${userId} (${code})`,
      );
    }
  }
}

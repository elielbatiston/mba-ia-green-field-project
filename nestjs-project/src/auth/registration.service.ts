import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ChannelHandleUnavailableException } from '../channels/channels.errors';
import { ChannelsService } from '../channels/channels.service';
import { isUniqueViolation } from '../database/unique-violation';
import { MailService } from '../mail/mail.service';
import { UserResponse, toUserResponse } from '../users/user.response';
import { UsersService } from '../users/users.service';
import { ActionTokensService } from './action-tokens.service';
import { EmailAlreadyExistsException } from './auth.errors';
import { RegisterDto } from './dto/register.dto';
import { UserActionTokenType } from './entities/user-action-token.entity';
import { PasswordHasherService } from './password-hasher.service';

const MAX_HANDLE_RACE_RETRIES = 5;

@Injectable()
export class RegistrationService {
  private readonly logger = new Logger(RegistrationService.name);

  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly users: UsersService,
    private readonly channels: ChannelsService,
    private readonly actionTokens: ActionTokensService,
    private readonly hasher: PasswordHasherService,
    private readonly mail: MailService,
  ) {}

  async register({ email, password }: RegisterDto): Promise<UserResponse> {
    // Hashed before the transaction: no connection is held while it runs.
    const passwordHash = await this.hasher.hash(password);
    const { user, channel, token } = await this.createAccount(
      email,
      passwordHash,
    );

    // The account is committed: a mail failure must not undo it (TD-17).
    try {
      await this.mail.sendEmailConfirmation(user.email, token);
    } catch (error) {
      const code = (error as { code?: string }).code ?? 'unknown';
      this.logger.warn(
        `Confirmation email not sent to user ${user.id} (${code})`,
      );
    }
    return toUserResponse(user, channel);
  }

  private async createAccount(email: string, passwordHash: string) {
    for (let retry = 0; ; retry++) {
      try {
        return await this.dataSource.transaction(async (manager) => {
          const user = await this.users.create(manager, {
            email,
            passwordHash,
          });
          const channel = await this.channels.createForUser(
            manager,
            user.id,
            email,
          );
          const token = await this.actionTokens.issue(
            manager,
            user.id,
            UserActionTokenType.EMAIL_CONFIRMATION,
          );
          return { user, channel, token };
        });
      } catch (error) {
        if (isUniqueViolation(error, 'UQ_users_email')) {
          throw new EmailAlreadyExistsException();
        }
        // Another registration took the handle between lookup and insert.
        if (!isUniqueViolation(error, 'UQ_channels_handle')) {
          throw error;
        }
        if (retry === MAX_HANDLE_RACE_RETRIES) {
          throw new ChannelHandleUnavailableException();
        }
      }
    }
  }
}

import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource } from 'typeorm';
import { ChannelHandleUnavailableException } from '../channels/channel-handle-unavailable.exception';
import { CHANNELS_HANDLE_CONSTRAINT } from '../channels/channels.constants';
import type { Channel } from '../channels/channel.entity';
import { ChannelsService } from '../channels/channels.service';
import { isUniqueViolation } from '../database/unique-violation';
import { UserResponseDto } from '../users/dto/user-response.dto';
import type { User } from '../users/user.entity';
import { USERS_EMAIL_CONSTRAINT } from '../users/users.constants';
import { UsersService } from '../users/users.service';
import { ActionTokensService } from './action-tokens.service';
import { REGISTRATION_HANDLE_RETRIES } from './auth.constants';
import { RegisterDto } from './dto/register.dto';
import { EmailAlreadyExistsException } from './email-already-exists.exception';
import { UserActionTokenType } from './entities/user-action-token.entity';
import {
  AUTH_MAIL_EVENTS,
  ConfirmationRequestedEvent,
} from './events/auth-mail.events';
import { PasswordHasherService } from './password-hasher.service';

interface NewAccount {
  user: User;
  channel: Channel;
  confirmationToken: string;
}

@Injectable()
export class RegistrationService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly passwordHasher: PasswordHasherService,
    private readonly usersService: UsersService,
    private readonly channelsService: ChannelsService,
    private readonly actionTokensService: ActionTokensService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async register(dto: RegisterDto): Promise<UserResponseDto> {
    const { user, channel, confirmationToken } = await this.createAccount(dto);

    // Published after the commit; the email is sent without being awaited.
    this.eventEmitter.emit(
      AUTH_MAIL_EVENTS.confirmationRequested,
      new ConfirmationRequestedEvent(user.id, user.email, confirmationToken),
    );
    return UserResponseDto.from(user, channel);
  }

  private async createAccount({
    email,
    password,
  }: RegisterDto): Promise<NewAccount> {
    // Hashed once, before any connection is taken: Argon2 is slow on purpose.
    const passwordHash = await this.passwordHasher.hash(password);
    for (let retry = 0; retry <= REGISTRATION_HANDLE_RETRIES; retry++) {
      try {
        return await this.runRegistrationTransaction(email, passwordHash);
      } catch (error) {
        if (isUniqueViolation(error, USERS_EMAIL_CONSTRAINT)) {
          throw new EmailAlreadyExistsException();
        }
        if (!isUniqueViolation(error, CHANNELS_HANDLE_CONSTRAINT)) {
          throw error;
        }
      }
    }
    throw new ChannelHandleUnavailableException();
  }

  private runRegistrationTransaction(
    email: string,
    passwordHash: string,
  ): Promise<NewAccount> {
    return this.dataSource.transaction(async (manager) => {
      const user = await this.usersService.create(manager, {
        email,
        passwordHash,
      });
      const channel = await this.channelsService.createForUser(
        manager,
        user.id,
        email,
      );
      const confirmationToken = await this.actionTokensService.issue(
        manager,
        user.id,
        UserActionTokenType.EMAIL_CONFIRMATION,
      );
      return { user, channel, confirmationToken };
    });
  }
}

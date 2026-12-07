import { Inject, Injectable } from '@nestjs/common';
import { type Clock, CLOCK } from '../../common/clock/clock';
import {
  CHANNELS_REPOSITORY,
  type ChannelsRepository,
} from '../../channels/channels.repository';
import { Channel } from '../../channels/channel.entity';
import { resolveUniqueChannelName } from '../../channels/channel-name.policy';
import { normalizeEmail } from '../../users/normalize-email';
import { User } from '../../users/user.entity';
import { EmailAlreadyRegisteredError } from '../../users/users.errors';
import {
  USERS_REPOSITORY,
  type UsersRepository,
} from '../../users/users.repository';
import { AUTH_OPTIONS, type AuthOptions } from '../auth.options';
import { ActionTokenType } from '../entities/user-action-token.entity';
import { AccountMailer } from './account-mailer.service';
import { ActionTokenService } from './action-token.service';
import { PasswordHasher } from './password-hasher.service';

export interface RegisterInput {
  email: string;
  password: string;
}

@Injectable()
export class RegistrationService {
  constructor(
    @Inject(USERS_REPOSITORY) private readonly users: UsersRepository,
    @Inject(CHANNELS_REPOSITORY) private readonly channels: ChannelsRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly actionTokens: ActionTokenService,
    private readonly mailer: AccountMailer,
    @Inject(AUTH_OPTIONS) private readonly options: AuthOptions,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * Cria a conta (inativa) e o canal, e envia o link de confirmação.
   * Se o envio falhar, a conta permanece e o usuário pode pedir um novo link.
   */
  async register(input: RegisterInput): Promise<void> {
    const email = normalizeEmail(input.email);

    if (await this.users.findByEmail(email)) {
      throw new EmailAlreadyRegisteredError();
    }

    const passwordHash = await this.passwordHasher.hash(input.password);
    const channelName = await resolveUniqueChannelName(email, (name) =>
      this.channels.isNameTaken(name),
    );

    const now = this.clock.now();
    const user = User.create({ email, passwordHash, now });
    const channel = Channel.create({ userId: user.id, name: channelName, now });
    await this.users.create(user, channel);

    const token = await this.actionTokens.issue({
      userId: user.id,
      type: ActionTokenType.EMAIL_CONFIRMATION,
      ttlMs: this.options.emailConfirmationTtlMs,
    });
    await this.mailer.sendEmailConfirmation(email, token);
  }
}

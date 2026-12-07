import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import {
  CHANNELS_REPOSITORY,
  type ChannelsRepository,
} from '../../channels/channels.repository';
import {
  USERS_REPOSITORY,
  type UsersRepository,
} from '../../users/users.repository';
import { type ProfileResponse } from '../auth.types';

@Injectable()
export class ProfileService {
  constructor(
    @Inject(USERS_REPOSITORY) private readonly users: UsersRepository,
    @Inject(CHANNELS_REPOSITORY) private readonly channels: ChannelsRepository,
  ) {}

  async getProfile(userId: string): Promise<ProfileResponse> {
    const user = await this.users.findById(userId);
    if (!user) {
      // Access token válido, porém o usuário não existe mais.
      throw new UnauthorizedException();
    }

    const channel = await this.channels.findByUserId(user.id);

    return {
      id: user.id,
      email: user.email,
      emailConfirmed: user.isEmailConfirmed,
      channel: channel ? { id: channel.id, name: channel.name } : null,
    };
  }
}

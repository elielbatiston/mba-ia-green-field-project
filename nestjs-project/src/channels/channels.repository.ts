import { Channel } from './channel.entity';

export const CHANNELS_REPOSITORY = Symbol('CHANNELS_REPOSITORY');

export interface ChannelsRepository {
  isNameTaken(name: string): Promise<boolean>;
  findByUserId(userId: string): Promise<Channel | null>;
}

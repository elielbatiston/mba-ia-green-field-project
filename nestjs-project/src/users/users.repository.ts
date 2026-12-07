import { Channel } from '../channels/channel.entity';
import { User } from './user.entity';

export const USERS_REPOSITORY = Symbol('USERS_REPOSITORY');

export interface UsersRepository {
  findById(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  /**
   * Persiste o usuário e seu canal atomicamente.
   * Lança `EmailAlreadyRegisteredError` ou `ChannelNameUnavailableError` em colisão.
   */
  create(user: User, channel: Channel): Promise<void>;
  save(user: User): Promise<void>;
}

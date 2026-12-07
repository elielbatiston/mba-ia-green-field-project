import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Channel } from '../channels/channel.entity';
import { ChannelNameUnavailableError } from '../channels/channels.errors';
import { getUniqueConstraintName } from '../database/postgres-errors';
import { User } from './user.entity';
import { EmailAlreadyRegisteredError } from './users.errors';
import { type UsersRepository } from './users.repository';

@Injectable()
export class TypeOrmUsersRepository implements UsersRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  private get repository(): Repository<User> {
    return this.dataSource.getRepository(User);
  }

  findById(id: string): Promise<User | null> {
    return this.repository.findOneBy({ id });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.repository.findOneBy({ email });
  }

  async create(user: User, channel: Channel): Promise<void> {
    try {
      await this.dataSource.transaction(async (manager) => {
        await manager.insert(User, user);
        await manager.insert(Channel, channel);
      });
    } catch (error) {
      switch (getUniqueConstraintName(error)) {
        case 'uq_users_email':
          throw new EmailAlreadyRegisteredError();
        case 'uq_channels_name':
          throw new ChannelNameUnavailableError();
        default:
          throw error;
      }
    }
  }

  async save(user: User): Promise<void> {
    await this.repository.save(user);
  }
}

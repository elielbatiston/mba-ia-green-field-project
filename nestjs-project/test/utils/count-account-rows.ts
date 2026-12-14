import { DataSource } from 'typeorm';
import { UserActionToken } from '../../src/auth/entities/user-action-token.entity';
import { Channel } from '../../src/channels/channel.entity';
import { User } from '../../src/users/user.entity';

/** Rows of the tables a registration writes to. */
export async function countAccountRows(
  dataSource: DataSource,
): Promise<{ users: number; channels: number; tokens: number }> {
  return {
    users: await dataSource.getRepository(User).count(),
    channels: await dataSource.getRepository(Channel).count(),
    tokens: await dataSource.getRepository(UserActionToken).count(),
  };
}

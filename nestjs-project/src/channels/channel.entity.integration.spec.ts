import { DataSource, Repository } from 'typeorm';
import { createTestDataSource } from '../../test/utils/create-test-data-source';
import { testEntities } from '../../test/utils/test-entities';
import { isUniqueViolation } from '../database/unique-violation';
import { User } from '../users/user.entity';
import { Channel } from './channel.entity';

describe('Channel entity (integration)', () => {
  let dataSource: DataSource;
  let repository: Repository<Channel>;

  async function insertUser(email: string): Promise<string> {
    const user = await dataSource
      .getRepository(User)
      .save({ email, passwordHash: 'hash' });
    return user.id;
  }

  const channelFor = (userId: string, handle: string) => ({
    userId,
    handle,
    name: handle,
  });

  beforeAll(async () => {
    dataSource = createTestDataSource(testEntities);
    await dataSource.initialize();
    await dataSource.runMigrations();
    repository = dataSource.getRepository(Channel);
  });

  beforeEach(async () => {
    await dataSource.query('DELETE FROM users');
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('should reject a duplicate handle with UQ_channels_handle', async () => {
    const first = await insertUser('ana@example.com');
    const second = await insertUser('ana@other.com');
    await repository.insert(channelFor(first, 'ana'));

    const error: unknown = await repository
      .insert(channelFor(second, 'ana'))
      .catch((e: unknown) => e);

    expect(isUniqueViolation(error, 'UQ_channels_handle')).toBe(true);
  });

  it('should reject a second channel for the same user', async () => {
    const userId = await insertUser('ana@example.com');
    await repository.insert(channelFor(userId, 'ana'));

    await expect(
      repository.insert(channelFor(userId, 'ana_two')),
    ).rejects.toMatchObject({ driverError: { code: '23505' } });
  });

  it('should delete the channel along with its user', async () => {
    const userId = await insertUser('ana@example.com');
    await repository.insert(channelFor(userId, 'ana'));

    await dataSource.getRepository(User).delete({ id: userId });

    await expect(repository.count()).resolves.toBe(0);
  });
});

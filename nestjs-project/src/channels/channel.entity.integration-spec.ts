import { DataSource, Repository } from 'typeorm';
import { createTestDataSource } from '../../test/utils/create-test-data-source';
import { isUniqueViolation } from '../database/unique-violation';
import { User } from '../users/user.entity';
import { Channel } from './channel.entity';

describe('Channel entity (integration)', () => {
  let dataSource: DataSource;
  let channels: Repository<Channel>;

  const createUser = (email: string) =>
    dataSource.getRepository(User).save({ email, passwordHash: 'hash' });

  const insert = (userId: string, handle: string) =>
    channels.save(channels.create({ userId, handle, name: handle }));

  beforeAll(async () => {
    dataSource = createTestDataSource([User, Channel]);
    await dataSource.initialize();
    await dataSource.runMigrations();
    channels = dataSource.getRepository(Channel);
  });

  beforeEach(async () => {
    await dataSource.query('TRUNCATE "users" CASCADE');
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('should reject a duplicate handle with UQ_channels_handle', async () => {
    const ana = await createUser('ana@mail.com');
    const bob = await createUser('bob@mail.com');
    await insert(ana.id, 'ana');

    const error: unknown = await insert(bob.id, 'ana').catch((e: unknown) => e);

    expect(isUniqueViolation(error, 'UQ_channels_handle')).toBe(true);
  });

  it('should reject a second channel for the same user', async () => {
    const ana = await createUser('ana@mail.com');
    await insert(ana.id, 'ana');

    await expect(insert(ana.id, 'ana2')).rejects.toThrow(/unique constraint/);
  });

  it('should be deleted with its user', async () => {
    const ana = await createUser('ana@mail.com');
    await insert(ana.id, 'ana');

    await dataSource.getRepository(User).delete(ana.id);

    await expect(channels.count()).resolves.toBe(0);
  });
});

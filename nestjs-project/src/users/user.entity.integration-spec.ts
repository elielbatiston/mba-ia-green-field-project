import { DataSource, Repository } from 'typeorm';
import { createTestDataSource } from '../../test/utils/create-test-data-source';
import { isUniqueViolation } from '../database/unique-violation';
import { User } from './user.entity';

describe('User entity (integration)', () => {
  let dataSource: DataSource;
  let users: Repository<User>;

  const data = { email: 'ana@mail.com', passwordHash: 'hash' };

  beforeAll(async () => {
    dataSource = createTestDataSource([User]);
    await dataSource.initialize();
    await dataSource.runMigrations();
    users = dataSource.getRepository(User);
  });

  beforeEach(async () => {
    await dataSource.query('TRUNCATE "users" CASCADE');
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('should reject a duplicate email with UQ_users_email', async () => {
    await users.save(users.create(data));

    const error: unknown = await users
      .save(users.create(data))
      .catch((e: unknown) => e);

    expect(isUniqueViolation(error, 'UQ_users_email')).toBe(true);
  });

  it('should not select the password hash by default', async () => {
    const { id } = await users.save(users.create(data));

    const found = await users.findOneByOrFail({ id });

    expect(found.passwordHash).toBeUndefined();
  });

  it('should default the timestamps and leave the email unconfirmed', async () => {
    const { id } = await users.save(users.create(data));

    const found = await users.findOneByOrFail({ id });

    expect(found.createdAt).toBeInstanceOf(Date);
    expect(found.updatedAt).toBeInstanceOf(Date);
    expect(found.emailConfirmedAt).toBeNull();
  });
});

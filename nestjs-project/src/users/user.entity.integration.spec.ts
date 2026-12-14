import { DataSource, Repository } from 'typeorm';
import { createTestDataSource } from '../../test/utils/create-test-data-source';
import { testEntities } from '../../test/utils/test-entities';
import { isUniqueViolation } from '../database/unique-violation';
import { User } from './user.entity';

describe('User entity (integration)', () => {
  let dataSource: DataSource;
  let repository: Repository<User>;

  const userData = { email: 'maria@example.com', passwordHash: 'hash' };

  beforeAll(async () => {
    dataSource = createTestDataSource(testEntities);
    await dataSource.initialize();
    await dataSource.runMigrations();
    repository = dataSource.getRepository(User);
  });

  beforeEach(async () => {
    await dataSource.query('DELETE FROM users');
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('should reject a duplicate email with UQ_users_email', async () => {
    await repository.insert({ ...userData });

    const error: unknown = await repository
      .insert({ ...userData })
      .catch((e: unknown) => e);

    expect(isUniqueViolation(error, 'UQ_users_email')).toBe(true);
  });

  it('should not select the password hash by default', async () => {
    await repository.insert({ ...userData });

    const user = await repository.findOneByOrFail({ email: userData.email });

    expect(user.passwordHash).toBeUndefined();
  });

  it('should default the id and timestamps and leave the email unconfirmed', async () => {
    await repository.insert({ ...userData });

    const user = await repository.findOneByOrFail({ email: userData.email });

    expect(user.id).toEqual(expect.any(String));
    expect(user.createdAt).toBeInstanceOf(Date);
    expect(user.updatedAt).toBeInstanceOf(Date);
    expect(user.emailConfirmedAt).toBeNull();
  });
});

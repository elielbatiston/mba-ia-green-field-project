import { randomUUID } from 'crypto';
import { DataSource, Repository } from 'typeorm';
import { createTestDataSource } from '../../../test/utils/create-test-data-source';
import { User } from '../../users/user.entity';
import { RefreshToken } from './refresh-token.entity';

describe('RefreshToken entity (integration)', () => {
  let dataSource: DataSource;
  let tokens: Repository<RefreshToken>;
  let userId: string;

  const token = (overrides: Partial<RefreshToken> = {}) => ({
    id: randomUUID(),
    userId,
    familyId: randomUUID(),
    expiresAt: new Date(Date.now() + 60_000),
    ...overrides,
  });

  beforeAll(async () => {
    dataSource = createTestDataSource([User, RefreshToken]);
    await dataSource.initialize();
    await dataSource.runMigrations();
    tokens = dataSource.getRepository(RefreshToken);
  });

  beforeEach(async () => {
    await dataSource.query('TRUNCATE "users" CASCADE');
    ({ id: userId } = await dataSource
      .getRepository(User)
      .save({ email: 'ana@mail.com', passwordHash: 'hash' }));
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('should be deleted with its user', async () => {
    await tokens.insert(token());

    await dataSource.getRepository(User).delete(userId);

    await expect(tokens.count()).resolves.toBe(0);
  });

  it('should enforce the replaced_by_id foreign key', async () => {
    await expect(
      tokens.insert(token({ replacedById: randomUUID() })),
    ).rejects.toThrow(/foreign key constraint/);
  });
});

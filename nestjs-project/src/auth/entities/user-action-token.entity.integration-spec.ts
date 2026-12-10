import { DataSource, Repository } from 'typeorm';
import { createTestDataSource } from '../../../test/utils/create-test-data-source';
import { User } from '../../users/user.entity';
import {
  UserActionToken,
  UserActionTokenType,
} from './user-action-token.entity';

describe('UserActionToken entity (integration)', () => {
  let dataSource: DataSource;
  let tokens: Repository<UserActionToken>;
  let userId: string;

  const token = () => ({
    userId,
    type: UserActionTokenType.EMAIL_CONFIRMATION,
    tokenHash: 'a'.repeat(64),
    expiresAt: new Date(Date.now() + 60_000),
  });

  beforeAll(async () => {
    dataSource = createTestDataSource([User, UserActionToken]);
    await dataSource.initialize();
    await dataSource.runMigrations();
    tokens = dataSource.getRepository(UserActionToken);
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

  it('should reject a duplicate token hash', async () => {
    await tokens.insert(token());

    await expect(tokens.insert(token())).rejects.toThrow(
      'UQ_user_action_tokens_token_hash',
    );
  });

  it('should be deleted with its user', async () => {
    await tokens.insert(token());

    await dataSource.getRepository(User).delete(userId);

    await expect(tokens.count()).resolves.toBe(0);
  });
});

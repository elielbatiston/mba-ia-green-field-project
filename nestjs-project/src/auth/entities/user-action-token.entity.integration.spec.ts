import { DataSource, Repository } from 'typeorm';
import { initTestDataSource } from '../../../test/utils/create-test-data-source';
import { insertUser } from '../../../test/utils/insert-user';
import { isUniqueViolation } from '../../database/unique-violation';
import { User } from '../../users/user.entity';
import {
  UserActionToken,
  UserActionTokenType,
} from './user-action-token.entity';

describe('UserActionToken entity (integration)', () => {
  let dataSource: DataSource;
  let repository: Repository<UserActionToken>;
  let userId: string;

  const token = () => ({
    userId,
    type: UserActionTokenType.EMAIL_CONFIRMATION,
    tokenHash: 'a'.repeat(64),
    expiresAt: new Date(Date.now() + 60_000),
  });

  beforeAll(async () => {
    dataSource = await initTestDataSource();
    repository = dataSource.getRepository(UserActionToken);
  });

  beforeEach(async () => {
    await dataSource.query('DELETE FROM users');
    userId = await insertUser(dataSource);
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('should reject a duplicate token_hash', async () => {
    await repository.insert(token());

    const error: unknown = await repository
      .insert(token())
      .catch((e: unknown) => e);

    expect(isUniqueViolation(error, 'UQ_user_action_tokens_token_hash')).toBe(
      true,
    );
  });

  it('should leave token_hash out of default selects', async () => {
    await repository.insert(token());

    const found = await repository.findOneByOrFail({ userId });

    expect(found.tokenHash).toBeUndefined();
  });

  it('should default the timestamps and leave used_at null', async () => {
    await repository.insert(token());

    const found = await repository.findOneByOrFail({ userId });

    expect(found.createdAt).toBeInstanceOf(Date);
    expect(found.updatedAt).toBeInstanceOf(Date);
    expect(found.usedAt).toBeNull();
  });

  it('should delete the token along with its user', async () => {
    await repository.insert(token());

    await dataSource.getRepository(User).delete({ id: userId });

    await expect(repository.count()).resolves.toBe(0);
  });
});

import { randomUUID } from 'node:crypto';
import { DataSource, Repository } from 'typeorm';
import { initTestDataSource } from '../../../test/utils/create-test-data-source';
import { insertUser } from '../../../test/utils/insert-user';
import { User } from '../../users/user.entity';
import { RefreshToken } from './refresh-token.entity';

describe('RefreshToken entity (integration)', () => {
  let dataSource: DataSource;
  let repository: Repository<RefreshToken>;
  let userId: string;

  const token = () => ({
    userId,
    familyId: randomUUID(),
    expiresAt: new Date(Date.now() + 60_000),
  });

  beforeAll(async () => {
    dataSource = await initTestDataSource();
    repository = dataSource.getRepository(RefreshToken);
  });

  beforeEach(async () => {
    await dataSource.query('DELETE FROM users');
    userId = await insertUser(dataSource);
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('should keep the given id and default the nullable columns', async () => {
    const id = randomUUID();

    await repository.insert({ id, ...token() });

    const found = await repository.findOneByOrFail({ id });
    expect(found.revokedAt).toBeNull();
    expect(found.replacedById).toBeNull();
    expect(found.createdAt).toBeInstanceOf(Date);
    expect(found.updatedAt).toBeInstanceOf(Date);
  });

  it('should reject a replaced_by_id that matches no token', async () => {
    await expect(
      repository.insert({ ...token(), replacedById: randomUUID() }),
    ).rejects.toMatchObject({ driverError: { code: '23503' } });
  });

  it('should delete rotated tokens along with their user', async () => {
    const successor = await repository.save(token());
    await repository.insert({ ...token(), replacedById: successor.id });

    await dataSource.getRepository(User).delete({ id: userId });

    await expect(repository.count()).resolves.toBe(0);
  });
});

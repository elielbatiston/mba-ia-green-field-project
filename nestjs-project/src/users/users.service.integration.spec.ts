import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { createTestDataSource } from '../../test/utils/create-test-data-source';
import { testEntities } from '../../test/utils/test-entities';
import { User } from './user.entity';
import { UsersService } from './users.service';

describe('UsersService (integration)', () => {
  let dataSource: DataSource;
  let service: UsersService;

  const userData = { email: 'maria@example.com', passwordHash: 'hash' };

  async function rolledBack(
    work: (manager: EntityManager) => Promise<unknown>,
  ): Promise<void> {
    const rollback = new Error('rollback');
    await expect(
      dataSource.transaction(async (manager) => {
        await work(manager);
        throw rollback;
      }),
    ).rejects.toBe(rollback);
  }

  beforeAll(async () => {
    dataSource = createTestDataSource(testEntities);
    await dataSource.initialize();
    await dataSource.runMigrations();

    const moduleRef = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getRepositoryToken(User),
          useValue: dataSource.getRepository(User),
        },
      ],
    }).compile();
    service = moduleRef.get(UsersService);
  });

  beforeEach(async () => {
    await dataSource.query('DELETE FROM users');
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('should find a user by email and by id', async () => {
    const created = await service.create(undefined, userData);

    const byEmail = await service.findByEmail(userData.email);
    const byId = await service.findById(created.id);

    expect(byEmail?.id).toBe(created.id);
    expect(byId?.email).toBe(userData.email);
    await expect(service.findByEmail('other@example.com')).resolves.toBeNull();
  });

  it('should return the hash only from findByEmailWithPassword', async () => {
    await service.create(undefined, userData);

    const user = await service.findByEmailWithPassword(userData.email);

    expect(user?.passwordHash).toBe(userData.passwordHash);
  });

  it('should not overwrite an existing confirmation timestamp', async () => {
    const { id } = await service.create(undefined, userData);
    await service.markEmailConfirmed(undefined, id);
    const first = (await service.findById(id))?.emailConfirmedAt;

    await service.markEmailConfirmed(undefined, id);

    expect(first).toBeInstanceOf(Date);
    expect((await service.findById(id))?.emailConfirmedAt).toEqual(first);
  });

  it('should update the password hash', async () => {
    const { id } = await service.create(undefined, userData);

    await service.updatePasswordHash(undefined, id, 'new-hash');

    const user = await service.findByEmailWithPassword(userData.email);
    expect(user?.passwordHash).toBe('new-hash');
  });

  it('should create inside the caller transaction', async () => {
    await rolledBack((manager) => service.create(manager, userData));

    await expect(service.findByEmail(userData.email)).resolves.toBeNull();
  });

  it('should update inside the caller transaction', async () => {
    const { id } = await service.create(undefined, userData);

    await rolledBack(async (manager) => {
      await service.markEmailConfirmed(manager, id);
      await service.updatePasswordHash(manager, id, 'new-hash');
    });

    const user = await service.findByEmailWithPassword(userData.email);
    expect(user?.emailConfirmedAt).toBeNull();
    expect(user?.passwordHash).toBe(userData.passwordHash);
  });

  it('should keep the row locked until the caller transaction ends', async () => {
    const { id } = await service.create(undefined, userData);
    const lockNow = 'SELECT id FROM users WHERE id = $1 FOR UPDATE NOWAIT';

    await dataSource.transaction(async (manager) => {
      await service.lockById(manager, id);

      await expect(dataSource.query(lockNow, [id])).rejects.toMatchObject({
        driverError: { code: '55P03' },
      });
    });

    await expect(dataSource.query(lockNow, [id])).resolves.toHaveLength(1);
  });
});

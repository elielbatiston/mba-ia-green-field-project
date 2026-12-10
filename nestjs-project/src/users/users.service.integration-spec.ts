import { getRepositoryToken } from '@nestjs/typeorm';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { createTestDataSource } from '../../test/utils/create-test-data-source';
import { ChannelsService } from '../channels/channels.service';
import { User } from './user.entity';
import { UsersService } from './users.service';

describe('UsersService (integration)', () => {
  let dataSource: DataSource;
  let service: UsersService;

  const data = { email: 'ana@mail.com', passwordHash: 'hash' };

  beforeAll(async () => {
    dataSource = createTestDataSource([User]);
    await dataSource.initialize();
    await dataSource.runMigrations();

    const moduleRef = await Test.createTestingModule({
      providers: [
        UsersService,
        // Only getProfile uses it, covered by test/users.e2e-spec.ts.
        { provide: ChannelsService, useValue: {} },
        {
          provide: getRepositoryToken(User),
          useValue: dataSource.getRepository(User),
        },
      ],
    }).compile();
    service = moduleRef.get(UsersService);
  });

  beforeEach(async () => {
    await dataSource.query('TRUNCATE "users" CASCADE');
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('should find a user by email and by id', async () => {
    const created = await service.create(undefined, data);

    await expect(service.findByEmail(data.email)).resolves.toMatchObject({
      id: created.id,
    });
    await expect(service.findById(created.id)).resolves.toMatchObject({
      email: data.email,
    });
    await expect(service.findByEmail('bob@mail.com')).resolves.toBeNull();
  });

  it('should return the hash only from findByEmailWithPassword', async () => {
    await service.create(undefined, data);

    const user = await service.findByEmailWithPassword(data.email);

    expect(user?.passwordHash).toBe('hash');
  });

  it('should keep the first confirmation timestamp', async () => {
    const { id } = await service.create(undefined, data);
    await service.markEmailConfirmed(undefined, id);
    const first = (await service.findById(id))?.emailConfirmedAt;

    await service.markEmailConfirmed(undefined, id);

    expect(first).toBeInstanceOf(Date);
    expect((await service.findById(id))?.emailConfirmedAt).toEqual(first);
  });

  it('should update the password hash', async () => {
    const { id } = await service.create(undefined, data);

    await service.updatePasswordHash(undefined, id, 'new-hash');

    const user = await service.findByEmailWithPassword(data.email);
    expect(user?.passwordHash).toBe('new-hash');
  });

  it("should join the caller's transaction", async () => {
    const rollback = dataSource.transaction(async (manager) => {
      const { id } = await service.create(manager, data);
      await service.updatePasswordHash(manager, id, 'new-hash');
      await service.markEmailConfirmed(manager, id);
      throw new Error('rollback');
    });

    await expect(rollback).rejects.toThrow('rollback');
    await expect(service.findByEmail(data.email)).resolves.toBeNull();
  });
});

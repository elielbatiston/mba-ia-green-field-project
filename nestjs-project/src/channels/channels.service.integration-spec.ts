import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { createTestDataSource } from '../../test/utils/create-test-data-source';
import { User } from '../users/user.entity';
import { Channel } from './channel.entity';
import { ChannelsService } from './channels.service';

describe('ChannelsService (integration)', () => {
  let dataSource: DataSource;
  let service: ChannelsService;

  const createUser = (email: string) =>
    dataSource.getRepository(User).save({ email, passwordHash: 'hash' });

  beforeAll(async () => {
    dataSource = createTestDataSource([User, Channel]);
    await dataSource.initialize();
    await dataSource.runMigrations();

    const moduleRef = await Test.createTestingModule({
      providers: [
        ChannelsService,
        {
          provide: getRepositoryToken(Channel),
          useValue: dataSource.getRepository(Channel),
        },
      ],
    }).compile();
    service = moduleRef.get(ChannelsService);
  });

  beforeEach(async () => {
    await dataSource.query('TRUNCATE "users" CASCADE');
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it("should insert inside the caller's transaction and roll back with it", async () => {
    const ana = await createUser('ana@mail.com');
    let handle: string | undefined;

    const rollback = dataSource.transaction(async (manager) => {
      handle = (await service.createForUser(manager, ana.id, ana.email)).handle;
      throw new Error('rollback');
    });

    await expect(rollback).rejects.toThrow('rollback');
    expect(handle).toBe('ana');
    await expect(service.findByUserId(ana.id)).resolves.toBeNull();
  });

  it('should suffix the handle when another user already holds it', async () => {
    const first = await createUser('ana@x.com');
    const second = await createUser('ana@y.com');
    await service.createForUser(undefined, first.id, first.email);

    await service.createForUser(undefined, second.id, second.email);

    const channel = await service.findByUserId(second.id);
    expect(channel?.handle).toMatch(/^ana_[a-z0-9]{3}$/);
  });
});

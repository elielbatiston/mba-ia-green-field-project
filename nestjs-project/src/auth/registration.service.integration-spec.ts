import { TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { createAuthTestModule } from '../../test/utils/create-auth-test-module';
import { cleanDatabase } from '../../test/utils/db-cleanup';
import { Channel } from '../channels/channel.entity';
import { ChannelsService } from '../channels/channels.service';
import { User } from '../users/user.entity';
import { EmailAlreadyExistsException } from './auth.errors';
import { UserActionToken } from './entities/user-action-token.entity';
import { RegistrationService } from './registration.service';

describe('RegistrationService (integration)', () => {
  let moduleRef: TestingModule;
  let service: RegistrationService;
  let dataSource: DataSource;

  const dto = { email: 'ana@mail.com', password: 'correct-horse' };

  const counts = () =>
    Promise.all(
      [User, Channel, UserActionToken].map((entity) =>
        dataSource.getRepository(entity).count(),
      ),
    );

  beforeAll(async () => {
    moduleRef = await createAuthTestModule();
    service = moduleRef.get(RegistrationService);
    dataSource = moduleRef.get(DataSource);
  });

  beforeEach(async () => {
    await cleanDatabase(moduleRef);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('should commit user, channel and token together', async () => {
    await service.register(dto);

    await expect(counts()).resolves.toEqual([1, 1, 1]);
  });

  it('should leave no user when the channel creation fails', async () => {
    const spy = jest
      .spyOn(moduleRef.get(ChannelsService, { strict: false }), 'createForUser')
      .mockRejectedValueOnce(new Error('channel failure'));

    await expect(service.register(dto)).rejects.toThrow('channel failure');

    await expect(counts()).resolves.toEqual([0, 0, 0]);
    spy.mockRestore();
  });

  it('should create one account for concurrent registrations', async () => {
    const results = await Promise.allSettled([
      service.register(dto),
      service.register(dto),
    ]);

    const failures = results.filter((r) => r.status === 'rejected');
    expect(failures).toHaveLength(1);
    expect(failures[0].reason).toBeInstanceOf(EmailAlreadyExistsException);
    await expect(counts()).resolves.toEqual([1, 1, 1]);
  });

  it('should give distinct handles to concurrent users sharing a prefix', async () => {
    const accounts = await Promise.all(
      ['x.com', 'y.com', 'z.com'].map((domain) =>
        service.register({ ...dto, email: `ana@${domain}` }),
      ),
    );

    const handles = accounts.map((account) => account.channel.handle);
    expect(new Set(handles).size).toBe(3);
  });
});

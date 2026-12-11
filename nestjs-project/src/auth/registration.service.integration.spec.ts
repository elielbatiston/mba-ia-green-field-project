import { EventEmitterModule } from '@nestjs/event-emitter';
import { TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { compileWithDatabase } from '../../test/utils/compile-with-database';
import { countAccountRows } from '../../test/utils/count-account-rows';
import { ChannelsService } from '../channels/channels.service';
import { Channel } from '../channels/channel.entity';
import { AuthModule } from './auth.module';
import { UserActionToken } from './entities/user-action-token.entity';
import { RegistrationService } from './registration.service';

describe('RegistrationService (integration)', () => {
  // `init()` is not called, so no listener is subscribed and no email is sent.
  let moduleRef: TestingModule;
  let dataSource: DataSource;
  let service: RegistrationService;

  const dto = { email: 'ana@mail.com', password: 'secret-password' };

  beforeAll(async () => {
    moduleRef = await compileWithDatabase(
      EventEmitterModule.forRoot(),
      AuthModule,
    );
    dataSource = moduleRef.get(DataSource);
    service = moduleRef.get(RegistrationService);
  });

  beforeEach(async () => {
    await dataSource.query('DELETE FROM users');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('should commit the user, channel and token together', async () => {
    const { id } = await service.register(dto);

    await expect(
      dataSource.getRepository(Channel).countBy({ userId: id }),
    ).resolves.toBe(1);
    await expect(
      dataSource.getRepository(UserActionToken).countBy({ userId: id }),
    ).resolves.toBe(1);
  });

  it('should leave no user when the channel cannot be created', async () => {
    jest
      .spyOn(moduleRef.get(ChannelsService), 'createForUser')
      .mockRejectedValue(new Error('channel failure'));

    await expect(service.register(dto)).rejects.toThrow('channel failure');

    await expect(countAccountRows(dataSource)).resolves.toEqual({
      users: 0,
      channels: 0,
      tokens: 0,
    });
  });

  it('should create one account for concurrent registrations of an email', async () => {
    const results = await Promise.allSettled([
      service.register(dto),
      service.register(dto),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
    expect(
      results.find((result) => result.status === 'rejected'),
    ).toMatchObject({ reason: { code: 'EMAIL_ALREADY_EXISTS' } });
    await expect(countAccountRows(dataSource)).resolves.toEqual({
      users: 1,
      channels: 1,
      tokens: 1,
    });
  });
});

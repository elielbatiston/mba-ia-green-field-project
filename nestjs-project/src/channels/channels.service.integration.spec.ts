import { DataSource } from 'typeorm';
import { createTestDataSource } from '../../test/utils/create-test-data-source';
import { rolledBack } from '../../test/utils/rolled-back';
import { testEntities } from '../../test/utils/test-entities';
import { User } from '../users/user.entity';
import { Channel } from './channel.entity';
import { ChannelsService } from './channels.service';

describe('ChannelsService (integration)', () => {
  let dataSource: DataSource;
  let service: ChannelsService;

  const email = 'john.doe@example.com';

  beforeAll(async () => {
    dataSource = createTestDataSource(testEntities);
    await dataSource.initialize();
    await dataSource.runMigrations();
    service = new ChannelsService(dataSource.getRepository(Channel));
  });

  beforeEach(async () => {
    await dataSource.query('DELETE FROM users');
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('should insert the channel in the caller transaction', async () => {
    const userId = await dataSource.transaction(async (manager) => {
      const user = await manager.save(User, { email, passwordHash: 'hash' });
      await service.createForUser(manager, user.id, email);
      return user.id;
    });

    await expect(service.findByUserId(userId)).resolves.toMatchObject({
      handle: 'johndoe',
      name: 'johndoe',
      description: null,
    });
  });

  it('should roll the channel back with the caller transaction', async () => {
    const user = await dataSource
      .getRepository(User)
      .save({ email, passwordHash: 'hash' });

    await rolledBack(dataSource, (manager) =>
      service.createForUser(manager, user.id, email),
    );

    await expect(service.findByUserId(user.id)).resolves.toBeNull();
  });
});

import { compileWithDatabase } from '../../test/utils/compile-with-database';
import { ChannelsModule } from './channels.module';
import { ChannelsService } from './channels.service';

describe('ChannelsModule (integration)', () => {
  it('should compile and provide ChannelsService', async () => {
    const moduleRef = await compileWithDatabase(ChannelsModule);

    expect(moduleRef.get(ChannelsService)).toBeInstanceOf(ChannelsService);
    await moduleRef.close();
  });
});

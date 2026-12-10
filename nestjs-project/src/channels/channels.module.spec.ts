import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import appConfig from '../config/app.config';
import { DatabaseModule } from '../database/database.module';
import { UsersModule } from '../users/users.module';
import { ChannelsModule } from './channels.module';
import { ChannelsService } from './channels.service';

describe('ChannelsModule', () => {
  it('should compile with its repository', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [appConfig],
        }),
        DatabaseModule,
        // Registers the User entity that Channel relates to.
        UsersModule,
        ChannelsModule,
      ],
    }).compile();

    expect(moduleRef.get(ChannelsService)).toBeInstanceOf(ChannelsService);
    await moduleRef.close();
  });
});

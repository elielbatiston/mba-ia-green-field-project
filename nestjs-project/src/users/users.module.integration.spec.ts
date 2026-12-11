import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import appConfig from '../config/app.config';
import { DatabaseModule } from '../database/database.module';
import { UsersModule } from './users.module';
import { UsersService } from './users.service';

describe('UsersModule (integration)', () => {
  it('should compile and provide UsersService', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [appConfig],
        }),
        DatabaseModule,
        UsersModule,
      ],
    }).compile();

    expect(moduleRef.get(UsersService)).toBeInstanceOf(UsersService);
    await moduleRef.close();
  });
});

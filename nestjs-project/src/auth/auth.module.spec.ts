import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getOptionsToken } from '@nestjs/throttler';
import appConfig from '../config/app.config';
import { DatabaseModule } from '../database/database.module';
import { UsersModule } from '../users/users.module';
import { ActionTokensService } from './action-tokens.service';
import { AuthModule } from './auth.module';

describe('AuthModule', () => {
  it('should compile with all its imports', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [appConfig],
        }),
        DatabaseModule,
        UsersModule,
        AuthModule,
      ],
    }).compile();

    expect(moduleRef.get(ActionTokensService)).toBeInstanceOf(
      ActionTokensService,
    );
    expect(
      moduleRef.get<{ name: string }[]>(getOptionsToken(), { strict: false }),
    ).toEqual([
      expect.objectContaining({ name: 'default' }),
      expect.objectContaining({ name: 'strict' }),
    ]);
    await moduleRef.close();
  });
});

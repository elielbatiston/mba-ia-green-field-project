import { EventEmitterModule } from '@nestjs/event-emitter';
import { TestingModule } from '@nestjs/testing';
import { setTimeout as sleep } from 'node:timers/promises';
import { DataSource } from 'typeorm';
import { compileWithDatabase } from '../../test/utils/compile-with-database';
import { insertUser } from '../../test/utils/insert-user';
import { UsersService } from '../users/users.service';
import { AuthModule } from './auth.module';
import { RefreshToken } from './entities/refresh-token.entity';
import { PasswordHasherService } from './password-hasher.service';
import { SessionService } from './session.service';

describe('SessionService (integration)', () => {
  const email = 'ana@example.com';
  const password = '12345678';

  let moduleRef: TestingModule;
  let dataSource: DataSource;
  let userId: string;

  beforeAll(async () => {
    moduleRef = await compileWithDatabase(
      EventEmitterModule.forRoot(),
      AuthModule,
    );
    // Runs `onModuleInit`, which prepares the dummy hash.
    await moduleRef.init();
    dataSource = moduleRef.get(DataSource);
  });

  beforeEach(async () => {
    await dataSource.query('DELETE FROM users');
    userId = await insertUser(dataSource, email);
    const usersService = moduleRef.get(UsersService);
    await usersService.updatePasswordHash(
      undefined,
      userId,
      await moduleRef.get(PasswordHasherService).hash(password),
    );
    await usersService.markEmailConfirmed(undefined, userId);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('should not open a session for a password being replaced', async () => {
    let login!: Promise<unknown>;

    await dataSource.transaction(async (manager) => {
      await moduleRef
        .get(UsersService)
        .updatePasswordHash(manager, userId, 'new-hash');
      // Still sees the old hash, then has to wait for this transaction.
      login = expect(
        moduleRef.get(SessionService).login(email, password),
      ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
      await sleep(300);
    });
    await login;

    await expect(dataSource.getRepository(RefreshToken).count()).resolves.toBe(
      0,
    );
  });
});

import { EventEmitterModule } from '@nestjs/event-emitter';
import { TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { compileWithDatabase } from '../../test/utils/compile-with-database';
import { insertUser } from '../../test/utils/insert-user';
import { UsersService } from '../users/users.service';
import { ActionTokensService } from './action-tokens.service';
import { AuthModule } from './auth.module';
import { RefreshToken } from './entities/refresh-token.entity';
import {
  UserActionToken,
  UserActionTokenType,
} from './entities/user-action-token.entity';
import { PasswordHasherService } from './password-hasher.service';
import { PasswordResetService } from './password-reset.service';
import { RefreshTokensService } from './refresh-tokens.service';

describe('PasswordResetService (integration)', () => {
  const email = 'ana@example.com';

  let moduleRef: TestingModule;
  let dataSource: DataSource;
  let service: PasswordResetService;
  let userId: string;
  let token: string;

  const state = async () => {
    const user = await moduleRef
      .get(UsersService)
      .findByEmailWithPassword(email);
    const { usedAt } = await dataSource
      .getRepository(UserActionToken)
      .findOneByOrFail({ userId });
    const { revokedAt } = await dataSource
      .getRepository(RefreshToken)
      .findOneByOrFail({ userId });
    return {
      passwordHash: user!.passwordHash,
      emailConfirmedAt: user!.emailConfirmedAt,
      usedAt,
      revokedAt,
    };
  };

  beforeAll(async () => {
    moduleRef = await compileWithDatabase(
      EventEmitterModule.forRoot(),
      AuthModule,
    );
    dataSource = moduleRef.get(DataSource);
    service = moduleRef.get(PasswordResetService);
  });

  beforeEach(async () => {
    await dataSource.query('DELETE FROM users');
    userId = await insertUser(dataSource, email);
    token = await dataSource.transaction((manager) =>
      moduleRef
        .get(ActionTokensService)
        .issue(manager, userId, UserActionTokenType.PASSWORD_RESET),
    );
    await moduleRef.get(RefreshTokensService).issue(dataSource.manager, userId);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('should change the password, confirm the email, revoke the sessions and use the token', async () => {
    await service.reset(token, 'new-password');

    const after = await state();
    await expect(
      moduleRef
        .get(PasswordHasherService)
        .verify(after.passwordHash, 'new-password'),
    ).resolves.toBe(true);
    expect(after.emailConfirmedAt).toBeInstanceOf(Date);
    expect(after.usedAt).toBeInstanceOf(Date);
    expect(after.revokedAt).toBeInstanceOf(Date);
  });

  it.each([
    ['hashing', () => jest.spyOn(moduleRef.get(PasswordHasherService), 'hash')],
    [
      'the password update',
      () => jest.spyOn(moduleRef.get(UsersService), 'updatePasswordHash'),
    ],
    [
      'the email confirmation',
      () => jest.spyOn(moduleRef.get(UsersService), 'markEmailConfirmed'),
    ],
    [
      'the session revocation',
      () => jest.spyOn(moduleRef.get(RefreshTokensService), 'revokeAllForUser'),
    ],
  ])('should change nothing when %s fails', async (_step, spy) => {
    const before = await state();
    spy().mockRejectedValue(new Error('step failure'));

    await expect(service.reset(token, 'new-password')).rejects.toThrow(
      'step failure',
    );

    await expect(state()).resolves.toEqual(before);
  });
});

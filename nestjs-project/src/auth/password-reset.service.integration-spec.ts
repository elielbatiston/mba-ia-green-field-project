import { TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { createAuthTestModule } from '../../test/utils/create-auth-test-module';
import { cleanDatabase } from '../../test/utils/db-cleanup';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { ActionTokensService } from './action-tokens.service';
import { RefreshToken } from './entities/refresh-token.entity';
import {
  UserActionToken,
  UserActionTokenType,
} from './entities/user-action-token.entity';
import { PasswordResetService } from './password-reset.service';
import { RefreshTokensService } from './refresh-tokens.service';

describe('PasswordResetService (integration)', () => {
  let moduleRef: TestingModule;
  let service: PasswordResetService;
  let dataSource: DataSource;
  let userId: string;
  let token: string;

  const state = async () => {
    const user = await moduleRef
      .get(UsersService, { strict: false })
      .findByEmailWithPassword('ana@mail.com');
    const actionToken = await dataSource
      .getRepository(UserActionToken)
      .findOneByOrFail({ userId });
    const refreshToken = await dataSource
      .getRepository(RefreshToken)
      .findOneByOrFail({ userId });
    return {
      passwordChanged: user?.passwordHash !== 'old-hash',
      confirmed: !!user?.emailConfirmedAt,
      tokenUsed: !!actionToken.usedAt,
      sessionRevoked: !!refreshToken.revokedAt,
    };
  };

  beforeAll(async () => {
    moduleRef = await createAuthTestModule();
    service = moduleRef.get(PasswordResetService);
    dataSource = moduleRef.get(DataSource);
  });

  beforeEach(async () => {
    await cleanDatabase(moduleRef);
    ({ id: userId } = await dataSource
      .getRepository(User)
      .save({ email: 'ana@mail.com', passwordHash: 'old-hash' }));
    await moduleRef.get(RefreshTokensService).issue(undefined, userId);
    token = await moduleRef
      .get(ActionTokensService)
      .issue(undefined, userId, UserActionTokenType.PASSWORD_RESET);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('should apply every effect of a reset', async () => {
    await service.reset(token, 'new-password');

    await expect(state()).resolves.toEqual({
      passwordChanged: true,
      confirmed: true,
      tokenUsed: true,
      sessionRevoked: true,
    });
  });

  it('should apply none of them when the last step fails', async () => {
    const spy = jest
      .spyOn(moduleRef.get(RefreshTokensService), 'revokeAllForUser')
      .mockRejectedValueOnce(new Error('revocation failure'));

    await expect(service.reset(token, 'new-password')).rejects.toThrow(
      'revocation failure',
    );

    await expect(state()).resolves.toEqual({
      passwordChanged: false,
      confirmed: false,
      tokenUsed: false,
      sessionRevoked: false,
    });
    spy.mockRestore();
  });
});

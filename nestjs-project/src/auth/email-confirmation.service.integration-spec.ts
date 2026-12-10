import { TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { createAuthTestModule } from '../../test/utils/create-auth-test-module';
import { cleanDatabase } from '../../test/utils/db-cleanup';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { ActionTokensService } from './action-tokens.service';
import { EmailConfirmationService } from './email-confirmation.service';
import {
  UserActionToken,
  UserActionTokenType,
} from './entities/user-action-token.entity';

describe('EmailConfirmationService (integration)', () => {
  let moduleRef: TestingModule;
  let service: EmailConfirmationService;
  let dataSource: DataSource;
  let userId: string;
  let token: string;

  const state = async () => ({
    confirmed: !!(
      await dataSource.getRepository(User).findOneByOrFail({ id: userId })
    ).emailConfirmedAt,
    used: !!(
      await dataSource.getRepository(UserActionToken).findOneByOrFail({
        userId,
      })
    ).usedAt,
  });

  beforeAll(async () => {
    moduleRef = await createAuthTestModule();
    service = moduleRef.get(EmailConfirmationService);
    dataSource = moduleRef.get(DataSource);
  });

  beforeEach(async () => {
    await cleanDatabase(moduleRef);
    ({ id: userId } = await dataSource
      .getRepository(User)
      .save({ email: 'ana@mail.com', passwordHash: 'hash' }));
    token = await moduleRef
      .get(ActionTokensService)
      .issue(undefined, userId, UserActionTokenType.EMAIL_CONFIRMATION);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('should confirm the email and use the token', async () => {
    await service.confirm(token);

    await expect(state()).resolves.toEqual({ confirmed: true, used: true });
  });

  it('should keep the token usable when the confirmation fails', async () => {
    const spy = jest
      .spyOn(
        moduleRef.get(UsersService, { strict: false }),
        'markEmailConfirmed',
      )
      .mockRejectedValueOnce(new Error('write failure'));

    await expect(service.confirm(token)).rejects.toThrow('write failure');

    await expect(state()).resolves.toEqual({ confirmed: false, used: false });
    spy.mockRestore();
  });
});

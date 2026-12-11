import { EventEmitterModule } from '@nestjs/event-emitter';
import { TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { compileWithDatabase } from '../../test/utils/compile-with-database';
import { insertUser } from '../../test/utils/insert-user';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { ActionTokensService } from './action-tokens.service';
import { AuthModule } from './auth.module';
import { EmailConfirmationService } from './email-confirmation.service';
import {
  UserActionToken,
  UserActionTokenType,
} from './entities/user-action-token.entity';

describe('EmailConfirmationService (integration)', () => {
  let moduleRef: TestingModule;
  let dataSource: DataSource;
  let service: EmailConfirmationService;
  let userId: string;
  let token: string;

  const findUser = () =>
    dataSource.getRepository(User).findOneByOrFail({ id: userId });
  const findToken = () =>
    dataSource.getRepository(UserActionToken).findOneByOrFail({ userId });

  beforeAll(async () => {
    moduleRef = await compileWithDatabase(
      EventEmitterModule.forRoot(),
      AuthModule,
    );
    dataSource = moduleRef.get(DataSource);
    service = moduleRef.get(EmailConfirmationService);
  });

  beforeEach(async () => {
    await dataSource.query('DELETE FROM users');
    userId = await insertUser(dataSource);
    token = await moduleRef
      .get(ActionTokensService)
      .issue(
        dataSource.manager,
        userId,
        UserActionTokenType.EMAIL_CONFIRMATION,
      );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('should confirm the user and mark the token as used', async () => {
    await service.confirm(token);

    expect((await findUser()).emailConfirmedAt).toBeInstanceOf(Date);
    expect((await findToken()).usedAt).toBeInstanceOf(Date);
  });

  it('should keep the token usable when the user cannot be confirmed', async () => {
    jest
      .spyOn(moduleRef.get(UsersService), 'markEmailConfirmed')
      .mockRejectedValue(new Error('update failure'));

    await expect(service.confirm(token)).rejects.toThrow('update failure');

    expect((await findToken()).usedAt).toBeNull();
  });

  it('should reject an expired token and leave the user unconfirmed', async () => {
    await dataSource
      .getRepository(UserActionToken)
      .update({ userId }, { expiresAt: new Date(Date.now() - 1000) });

    await expect(service.confirm(token)).rejects.toMatchObject({
      code: 'INVALID_OR_EXPIRED_TOKEN',
    });

    expect((await findUser()).emailConfirmedAt).toBeNull();
  });
});

import { randomBytes, randomUUID } from 'crypto';
import { TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { createAuthTestModule } from '../../test/utils/create-auth-test-module';
import { cleanDatabase } from '../../test/utils/db-cleanup';
import { User } from '../users/user.entity';
import { RefreshToken } from './entities/refresh-token.entity';
import {
  UserActionToken,
  UserActionTokenType,
} from './entities/user-action-token.entity';
import { TokenCleanupService } from './token-cleanup.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number) => new Date(Date.now() + days * DAY_MS);

describe('TokenCleanupService (integration)', () => {
  let moduleRef: TestingModule;
  let dataSource: DataSource;
  let userId: string;

  beforeAll(async () => {
    moduleRef = await createAuthTestModule();
    dataSource = moduleRef.get(DataSource);
  });

  beforeEach(async () => {
    await cleanDatabase(moduleRef);
    ({ id: userId } = await dataSource
      .getRepository(User)
      .save({ email: 'ana@mail.com', passwordHash: 'hash' }));
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  const insertRefreshToken = async (expiresAt: Date, revokedAt?: Date) => {
    const id = randomUUID();
    await dataSource.getRepository(RefreshToken).insert({
      id,
      userId,
      familyId: randomUUID(),
      expiresAt,
      revokedAt,
    });
    return id;
  };

  const insertActionToken = async (expiresAt: Date) => {
    const tokenHash = randomBytes(32).toString('hex');
    await dataSource.getRepository(UserActionToken).insert({
      userId,
      type: UserActionTokenType.PASSWORD_RESET,
      tokenHash,
      expiresAt,
    });
    return tokenHash;
  };

  it('should delete only rows expired for more than 7 days', async () => {
    await insertRefreshToken(daysFromNow(-8));
    await insertActionToken(daysFromNow(-8));
    await insertActionToken(daysFromNow(-30));
    const keptRefresh = [
      await insertRefreshToken(daysFromNow(-6), new Date()),
      await insertRefreshToken(daysFromNow(7)),
    ];
    const keptAction = [
      await insertActionToken(daysFromNow(-6)),
      await insertActionToken(daysFromNow(1)),
    ];

    const deleted = await moduleRef.get(TokenCleanupService).cleanup();

    const refreshRows = await dataSource.getRepository(RefreshToken).find();
    const actionRows = await dataSource.getRepository(UserActionToken).find();
    expect(deleted).toEqual({ refreshTokens: 1, actionTokens: 2 });
    expect(refreshRows.map((row) => row.id).sort()).toEqual(keptRefresh.sort());
    expect(actionRows.map((row) => row.tokenHash).sort()).toEqual(
      keptAction.sort(),
    );
  });
});

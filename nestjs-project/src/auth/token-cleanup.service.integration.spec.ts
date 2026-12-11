import { EventEmitterModule } from '@nestjs/event-emitter';
import { TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { compileWithDatabase } from '../../test/utils/compile-with-database';
import { insertUser } from '../../test/utils/insert-user';
import { AuthModule } from './auth.module';
import { RefreshToken } from './entities/refresh-token.entity';
import {
  UserActionToken,
  UserActionTokenType,
} from './entities/user-action-token.entity';
import { TokenCleanupService } from './token-cleanup.service';

describe('TokenCleanupService (integration)', () => {
  const DAY_MS = 24 * 60 * 60 * 1000;

  let moduleRef: TestingModule;
  let dataSource: DataSource;
  let service: TokenCleanupService;
  let userId: string;

  /** Negative days are in the past. */
  const fromNow = (days: number) => new Date(Date.now() + days * DAY_MS);

  const insertRefreshToken = async (
    expiresInDays: number,
    revokedAt: Date | null = null,
  ) => {
    const id = randomUUID();
    await dataSource.getRepository(RefreshToken).insert({
      id,
      userId,
      familyId: randomUUID(),
      expiresAt: fromNow(expiresInDays),
      revokedAt,
    });
    return id;
  };

  const insertActionToken = async (expiresInDays: number) => {
    const id = randomUUID();
    await dataSource.getRepository(UserActionToken).insert({
      id,
      userId,
      type: UserActionTokenType.EMAIL_CONFIRMATION,
      tokenHash: id.replaceAll('-', '').padEnd(64, '0'),
      expiresAt: fromNow(expiresInDays),
    });
    return id;
  };

  const remainingIds = async (
    entity: typeof RefreshToken | typeof UserActionToken,
  ) => (await dataSource.getRepository(entity).find()).map((row) => row.id);

  beforeAll(async () => {
    moduleRef = await compileWithDatabase(
      EventEmitterModule.forRoot(),
      AuthModule,
    );
    dataSource = moduleRef.get(DataSource);
    service = moduleRef.get(TokenCleanupService);
  });

  beforeEach(async () => {
    await dataSource.query('DELETE FROM users');
    userId = await insertUser(dataSource);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('should delete only the rows expired more than 7 days ago', async () => {
    await insertRefreshToken(-8);
    await insertRefreshToken(-30, fromNow(-31));
    const keptRefresh = [
      await insertRefreshToken(-6),
      await insertRefreshToken(1),
    ];
    await insertActionToken(-8);
    const keptAction = [
      await insertActionToken(-6),
      await insertActionToken(1),
    ];

    const deleted = await service.deleteExpiredTokens();

    expect(deleted).toEqual({ refreshTokens: 2, actionTokens: 1 });
    expect((await remainingIds(RefreshToken)).sort()).toEqual(
      keptRefresh.sort(),
    );
    expect((await remainingIds(UserActionToken)).sort()).toEqual(
      keptAction.sort(),
    );
  });

  it('should keep a revoked token that expired less than 7 days ago', async () => {
    const revoked = await insertRefreshToken(-6, fromNow(-6));

    await service.deleteExpiredTokens();

    await expect(remainingIds(RefreshToken)).resolves.toEqual([revoked]);
  });
});

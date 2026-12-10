import { createHash } from 'crypto';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { createTestDataSource } from '../../test/utils/create-test-data-source';
import { User } from '../users/user.entity';
import { ActionTokensService } from './action-tokens.service';
import authConfig from './auth.config';
import {
  UserActionToken,
  UserActionTokenType,
} from './entities/user-action-token.entity';

const { EMAIL_CONFIRMATION, PASSWORD_RESET } = UserActionTokenType;

describe('ActionTokensService (integration)', () => {
  let dataSource: DataSource;
  let tokens: Repository<UserActionToken>;
  let service: ActionTokensService;
  let userId: string;

  beforeAll(async () => {
    dataSource = createTestDataSource([User, UserActionToken]);
    await dataSource.initialize();
    await dataSource.runMigrations();
    tokens = dataSource.getRepository(UserActionToken);

    const moduleRef = await Test.createTestingModule({
      providers: [
        ActionTokensService,
        { provide: getRepositoryToken(UserActionToken), useValue: tokens },
        {
          provide: authConfig.KEY,
          useValue: { confirmationTokenTtl: 86400, resetTokenTtl: 3600 },
        },
      ],
    }).compile();
    service = moduleRef.get(ActionTokensService);
  });

  beforeEach(async () => {
    await dataSource.query('TRUNCATE "users" CASCADE');
    ({ id: userId } = await dataSource
      .getRepository(User)
      .save({ email: 'ana@mail.com', passwordHash: 'hash' }));
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('should store only the SHA-256 of the token', async () => {
    const raw = await service.issue(undefined, userId, EMAIL_CONFIRMATION);

    const [stored] = await tokens.find();

    expect(raw).toMatch(/^[0-9a-f]{64}$/);
    expect(stored.tokenHash).toBe(
      createHash('sha256').update(raw).digest('hex'),
    );
    expect(stored.tokenHash).not.toBe(raw);
  });

  it('should invalidate earlier unused tokens of the same type only', async () => {
    const first = await service.issue(undefined, userId, EMAIL_CONFIRMATION);
    const reset = await service.issue(undefined, userId, PASSWORD_RESET);
    const second = await service.issue(undefined, userId, EMAIL_CONFIRMATION);

    await expect(
      service.consume(undefined, first, EMAIL_CONFIRMATION),
    ).resolves.toBeNull();
    await expect(
      service.consume(undefined, second, EMAIL_CONFIRMATION),
    ).resolves.toBe(userId);
    await expect(
      service.consume(undefined, reset, PASSWORD_RESET),
    ).resolves.toBe(userId);
  });

  it('should consume a token only once', async () => {
    const raw = await service.issue(undefined, userId, PASSWORD_RESET);

    await expect(service.consume(undefined, raw, PASSWORD_RESET)).resolves.toBe(
      userId,
    );
    await expect(
      service.consume(undefined, raw, PASSWORD_RESET),
    ).resolves.toBeNull();
  });

  it('should let exactly one of two concurrent consumes win', async () => {
    const raw = await service.issue(undefined, userId, PASSWORD_RESET);

    const results = await Promise.all([
      service.consume(undefined, raw, PASSWORD_RESET),
      service.consume(undefined, raw, PASSWORD_RESET),
    ]);

    expect(results.filter(Boolean)).toEqual([userId]);
  });

  it('should not consume an expired token', async () => {
    const raw = await service.issue(undefined, userId, EMAIL_CONFIRMATION);
    await tokens.update({ userId }, { expiresAt: new Date(Date.now() - 1000) });

    await expect(
      service.consume(undefined, raw, EMAIL_CONFIRMATION),
    ).resolves.toBeNull();
  });

  it('should not consume a token of another type', async () => {
    const raw = await service.issue(undefined, userId, EMAIL_CONFIRMATION);

    await expect(
      service.consume(undefined, raw, PASSWORD_RESET),
    ).resolves.toBeNull();
  });

  it.each([
    [EMAIL_CONFIRMATION, 86400],
    [PASSWORD_RESET, 3600],
  ])('should expire a %s token after %i seconds', async (type, ttl) => {
    const before = Date.now();

    await service.issue(undefined, userId, type);

    const [stored] = await tokens.find();
    expect(stored.expiresAt.getTime()).toBeGreaterThanOrEqual(
      before + ttl * 1000,
    );
    expect(stored.expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + ttl * 1000,
    );
  });
});

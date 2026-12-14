import { Test } from '@nestjs/testing';
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { DataSource, EntityManager } from 'typeorm';
import { initTestDataSource } from '../../test/utils/create-test-data-source';
import { expireActionTokens } from '../../test/utils/expire-action-tokens';
import { insertUser } from '../../test/utils/insert-user';
import { ActionTokensService } from './action-tokens.service';
import authConfig from './auth.config';
import {
  UserActionToken,
  UserActionTokenType,
} from './entities/user-action-token.entity';

describe('ActionTokensService (integration)', () => {
  const { EMAIL_CONFIRMATION, PASSWORD_RESET } = UserActionTokenType;
  const ttl = { confirmationTokenTtl: 86400, resetTokenTtl: 3600 };

  let dataSource: DataSource;
  let service: ActionTokensService;
  let userId: string;

  const issue = (type = EMAIL_CONFIRMATION) =>
    service.issue(dataSource.manager, userId, type);

  const consume = (rawToken: string, type = EMAIL_CONFIRMATION) =>
    service.consume(dataSource.manager, rawToken, type);

  const storedTokens = () =>
    dataSource
      .getRepository(UserActionToken)
      .createQueryBuilder('token')
      .addSelect('token.tokenHash')
      .getMany();

  beforeAll(async () => {
    dataSource = await initTestDataSource();

    const moduleRef = await Test.createTestingModule({
      providers: [
        ActionTokensService,
        { provide: DataSource, useValue: dataSource },
        { provide: authConfig.KEY, useValue: ttl },
      ],
    }).compile();
    service = moduleRef.get(ActionTokensService);
  });

  beforeEach(async () => {
    await dataSource.query('DELETE FROM users');
    userId = await insertUser(dataSource);
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('should store only the SHA-256 hex of the token', async () => {
    const rawToken = await issue();

    const [stored] = await storedTokens();

    expect(rawToken).toMatch(/^[0-9a-f]{64}$/);
    expect(stored.tokenHash).toBe(
      createHash('sha256').update(rawToken).digest('hex'),
    );
    expect(stored.tokenHash).not.toBe(rawToken);
  });

  it.each([
    [EMAIL_CONFIRMATION, ttl.confirmationTokenTtl],
    [PASSWORD_RESET, ttl.resetTokenTtl],
  ])('should expire a %s token after its TTL', async (type, seconds) => {
    const before = Date.now();

    await issue(type);

    const [stored] = await storedTokens();
    const lifetime = stored.expiresAt.getTime() - before;
    expect(lifetime).toBeGreaterThanOrEqual(seconds * 1000);
    expect(lifetime).toBeLessThan((seconds + 5) * 1000);
  });

  it('should replace earlier unused tokens of the same type only', async () => {
    const first = await issue();
    const reset = await issue(PASSWORD_RESET);

    const second = await issue();

    await expect(consume(first)).resolves.toBeNull();
    await expect(consume(second)).resolves.toBe(userId);
    await expect(consume(reset, PASSWORD_RESET)).resolves.toBe(userId);
  });

  it('should keep used tokens when issuing a new one', async () => {
    await consume(await issue());

    await issue();

    await expect(storedTokens()).resolves.toHaveLength(2);
  });

  it('should consume a token only once', async () => {
    const rawToken = await issue();
    const [issued] = await storedTokens();

    await expect(consume(rawToken)).resolves.toBe(userId);
    await expect(consume(rawToken)).resolves.toBeNull();

    const [used] = await storedTokens();
    expect(used.usedAt).toBeInstanceOf(Date);
    expect(used.updatedAt.getTime()).toBeGreaterThan(
      issued.updatedAt.getTime(),
    );
  });

  it('should not consume an expired token', async () => {
    const rawToken = await issue();
    await expireActionTokens(dataSource);

    await expect(consume(rawToken)).resolves.toBeNull();
  });

  it('should not consume a token as another type', async () => {
    const rawToken = await issue();

    await expect(consume(rawToken, PASSWORD_RESET)).resolves.toBeNull();
    await expect(consume(rawToken)).resolves.toBe(userId);
  });

  it('should leave one usable token after two concurrent issues', async () => {
    const issueIn = (manager: EntityManager) =>
      service.issue(manager, userId, EMAIL_CONFIRMATION);
    let second!: Promise<string>;

    await dataSource.transaction(async (manager) => {
      await issueIn(manager);
      // Starts while the first token is still uncommitted.
      second = dataSource.transaction(issueIn);
      await sleep(200);
    });

    await expect(consume(await second)).resolves.toBe(userId);
    await expect(storedTokens()).resolves.toHaveLength(1);
  });

  it('should let exactly one of two concurrent consumes win', async () => {
    const rawToken = await issue();
    const consumeInTransaction = () =>
      dataSource.transaction((manager) =>
        service.consume(manager, rawToken, EMAIL_CONFIRMATION),
      );

    const results = await Promise.all([
      consumeInTransaction(),
      consumeInTransaction(),
    ]);

    expect(results.filter((result) => result === userId)).toHaveLength(1);
    expect(results.filter((result) => result === null)).toHaveLength(1);
  });
});

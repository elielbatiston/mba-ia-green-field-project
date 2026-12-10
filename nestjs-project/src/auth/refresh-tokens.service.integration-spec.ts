import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { createTestDataSource } from '../../test/utils/create-test-data-source';
import { User } from '../users/user.entity';
import {
  InvalidRefreshTokenException,
  TokenReuseDetectedException,
} from './auth.errors';
import { RefreshToken } from './entities/refresh-token.entity';
import jwtConfig from './jwt/jwt.config';
import { RefreshTokensService } from './refresh-tokens.service';

describe('RefreshTokensService (integration)', () => {
  let dataSource: DataSource;
  let tokens: Repository<RefreshToken>;
  let service: RefreshTokensService;
  let userId: string;
  const jwt = new JwtService({ secret: jwtConfig().accessSecret });

  const activeCount = (familyId?: string) =>
    tokens.countBy({ revokedAt: IsNull(), ...(familyId && { familyId }) });

  const familyOf = async (id: string) =>
    (await tokens.findOneByOrFail({ id })).familyId;

  beforeAll(async () => {
    dataSource = createTestDataSource([User, RefreshToken]);
    await dataSource.initialize();
    await dataSource.runMigrations();
    tokens = dataSource.getRepository(RefreshToken);

    const moduleRef = await Test.createTestingModule({
      providers: [
        RefreshTokensService,
        { provide: getDataSourceToken(), useValue: dataSource },
        { provide: JwtService, useValue: jwt },
        { provide: jwtConfig.KEY, useValue: jwtConfig() },
      ],
    }).compile();
    service = moduleRef.get(RefreshTokensService);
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

  it('should store the expiry carried by the JWT, 7 days ahead', async () => {
    const { id, token, expiresAt } = await service.issue(undefined, userId);

    const { iat, exp } = jwt.decode<{ iat: number; exp: number }>(token);

    expect(exp - iat).toBe(604800);
    expect(expiresAt.getTime()).toBe(exp * 1000);
    expect((await tokens.findOneByOrFail({ id })).expiresAt).toEqual(expiresAt);
  });

  it('should link the old token to its replacement in the same family', async () => {
    const first = await service.issue(undefined, userId);

    const rotated = await service.rotate(first.token);

    const { jti } = jwt.decode<{ jti: string }>(rotated.token);
    const old = await tokens.findOneByOrFail({ id: first.id });
    expect(rotated.userId).toBe(userId);
    expect(old.revokedAt).toBeInstanceOf(Date);
    expect(old.replacedById).toBe(jti);
    expect(await familyOf(jti)).toBe(old.familyId);
  });

  it('should revoke only the reused family', async () => {
    const first = await service.issue(undefined, userId);
    const other = await service.issue(undefined, userId);
    const rotated = await service.rotate(first.token);

    await expect(service.rotate(first.token)).rejects.toThrow(
      TokenReuseDetectedException,
    );

    expect(await activeCount(await familyOf(first.id))).toBe(0);
    expect(await activeCount(await familyOf(other.id))).toBe(1);
    await expect(service.rotate(rotated.token)).rejects.toThrow(
      InvalidRefreshTokenException,
    );
  });

  it('should let one of two concurrent rotations succeed', async () => {
    const { token } = await service.issue(undefined, userId);

    const results = await Promise.allSettled([
      service.rotate(token),
      service.rotate(token),
    ]);

    const failures = results.filter((r) => r.status === 'rejected');
    expect(failures).toHaveLength(1);
    expect(failures[0].reason).toBeInstanceOf(TokenReuseDetectedException);
  });

  it('should leave no live token when a revocation races a rotation', async () => {
    const { token } = await service.issue(undefined, userId);

    await Promise.allSettled([
      service.rotate(token),
      service.revokeAllForUser(undefined, userId),
    ]);

    expect(await activeCount()).toBe(0);
  });

  it('should revoke every family of the user', async () => {
    await service.issue(undefined, userId);
    await service.issue(undefined, userId);

    await service.revokeAllForUser(undefined, userId);

    expect(await activeCount()).toBe(0);
  });
});

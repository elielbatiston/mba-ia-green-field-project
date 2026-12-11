import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { initTestDataSource } from '../../test/utils/create-test-data-source';
import { insertUser } from '../../test/utils/insert-user';
import { leaveGraceWindow } from '../../test/utils/leave-grace-window';
import { ChannelsService } from '../channels/channels.service';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import authConfig from './auth.config';
import { RefreshToken } from './entities/refresh-token.entity';
import { InvalidRefreshTokenException } from './invalid-refresh-token.exception';
import jwtConfig from './jwt/jwt.config';
import {
  RefreshTokenPayload,
  RefreshTokensService,
} from './refresh-tokens.service';
import { TokenReuseDetectedException } from './token-reuse-detected.exception';

describe('RefreshTokensService (integration)', () => {
  const refreshTtl = 604800;

  let dataSource: DataSource;
  let service: RefreshTokensService;
  let jwtService: JwtService;
  let userId: string;

  const issue = () =>
    dataSource.transaction((manager) => service.issue(manager, userId));

  const revokeAll = () =>
    dataSource.transaction((manager) =>
      service.revokeAllForUser(manager, userId),
    );

  const claims = (token: string) =>
    jwtService.decode<RefreshTokenPayload>(token);

  const rows = () => dataSource.getRepository(RefreshToken).find();

  const rowOf = (token: string) =>
    dataSource
      .getRepository(RefreshToken)
      .findOneByOrFail({ id: claims(token).jti });

  const activeIds = async () =>
    (await rows()).filter((row) => !row.revokedAt).map((row) => row.id);

  beforeAll(async () => {
    dataSource = await initTestDataSource();

    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ signOptions: { expiresIn: 900 } })],
      providers: [
        RefreshTokensService,
        UsersService,
        { provide: ChannelsService, useValue: {} },
        { provide: DataSource, useValue: dataSource },
        {
          provide: getRepositoryToken(User),
          useValue: dataSource.getRepository(User),
        },
        {
          provide: jwtConfig.KEY,
          useValue: { refreshSecret: 'r'.repeat(32), refreshTtl },
        },
        { provide: authConfig.KEY, useValue: { refreshGraceTtl: 10 } },
      ],
    }).compile();
    service = moduleRef.get(RefreshTokensService);
    jwtService = moduleRef.get(JwtService);
  });

  beforeEach(async () => {
    await dataSource.query('DELETE FROM users');
    userId = await insertUser(dataSource);
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('should issue a token that expires with its row', async () => {
    const { token, expiresAt } = await issue();

    const { sub, fam, typ, iat, exp } = claims(token);
    const stored = await rowOf(token);
    expect({ sub, fam, typ }).toEqual({
      sub: userId,
      fam: stored.familyId,
      typ: 'refresh',
    });
    expect(exp - iat).toBe(refreshTtl);
    expect(stored.expiresAt).toEqual(expiresAt);
    expect(stored.expiresAt.getTime()).toBe(exp * 1000);
  });

  it('should link the old token to its successor', async () => {
    const first = await issue();

    const next = await service.rotate(first.token);

    const [old, successor] = [
      await rowOf(first.token),
      await rowOf(next.token),
    ];
    expect(next.userId).toBe(userId);
    expect(successor.familyId).toBe(old.familyId);
    expect(successor.revokedAt).toBeNull();
    expect(old.revokedAt).toBeInstanceOf(Date);
    expect(old.replacedById).toBe(successor.id);
    expect(old.updatedAt.getTime()).toBeGreaterThan(old.createdAt.getTime());
  });

  it('should return the same successor within the window', async () => {
    const first = await issue();
    const next = await service.rotate(first.token);
    const before = await rows();

    const repeated = await service.rotate(first.token);

    expect(repeated).toEqual(next);
    await expect(rows()).resolves.toEqual(before);
  });

  it('should revoke only the reused family after the window', async () => {
    const first = await issue();
    const other = await issue();
    const next = await service.rotate(first.token);
    await leaveGraceWindow(dataSource);

    await expect(service.rotate(first.token)).rejects.toThrow(
      TokenReuseDetectedException,
    );

    await expect(activeIds()).resolves.toEqual([claims(other.token).jti]);
    await expect(service.rotate(next.token)).rejects.toThrow(
      InvalidRefreshTokenException,
    );
  });

  it('should reject a repeat once the family is revoked', async () => {
    const first = await issue();
    const next = await service.rotate(first.token);
    await service.rotate(next.token);
    await revokeAll();

    await expect(service.rotate(first.token)).rejects.toThrow(
      InvalidRefreshTokenException,
    );
  });

  it('should give two concurrent rotations the same successor', async () => {
    const first = await issue();

    const [a, b] = await Promise.all([
      service.rotate(first.token),
      service.rotate(first.token),
    ]);

    expect(a).toEqual(b);
    await expect(rows()).resolves.toHaveLength(2);
  });

  it('should revoke every family of the user', async () => {
    await issue();
    await issue();

    await revokeAll();

    await expect(activeIds()).resolves.toEqual([]);
  });

  it('should leave no active token when revoking during a rotation', async () => {
    const first = await issue();

    await Promise.allSettled([service.rotate(first.token), revokeAll()]);

    await expect(activeIds()).resolves.toEqual([]);
  });
});

import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import {
  InvalidRefreshTokenException,
  TokenReuseDetectedException,
} from './auth.errors';
import jwtConfig from './jwt/jwt.config';
import { RefreshTokensService } from './refresh-tokens.service';

describe('RefreshTokensService', () => {
  const config = {
    accessSecret: 'test-access-secret-0000000000000000',
    refreshSecret: 'test-refresh-secret-000000000000000',
    accessTtl: 900,
    refreshTtl: 604800,
  };
  const jwt = new JwtService({ secret: config.accessSecret });
  const manager = {
    query: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    insert: jest.fn(),
  };
  const dataSource = {
    manager,
    transaction: jest.fn((work: (m: typeof manager) => unknown) =>
      work(manager),
    ),
  };
  let service: RefreshTokensService;

  const sign = (typ: string, secret = config.refreshSecret) =>
    jwt.signAsync({ sub: 'user', fam: 'family', jti: 'id', typ }, { secret });

  const row = (overrides: object) => ({
    id: 'id',
    userId: 'user',
    familyId: 'family',
    expiresAt: new Date(Date.now() + 60_000),
    revokedAt: null,
    replacedById: null,
    ...overrides,
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        RefreshTokensService,
        { provide: getDataSourceToken(), useValue: dataSource },
        { provide: JwtService, useValue: jwt },
        { provide: jwtConfig.KEY, useValue: config },
      ],
    }).compile();
    service = moduleRef.get(RefreshTokensService);
  });

  it('should reject a bad signature', async () => {
    const token = await sign('refresh', config.accessSecret);

    await expect(service.rotate(token)).rejects.toThrow(
      InvalidRefreshTokenException,
    );
    expect(manager.findOne).not.toHaveBeenCalled();
  });

  it('should reject a token whose typ is not refresh', async () => {
    const token = await sign('access');

    await expect(service.rotate(token)).rejects.toThrow(
      InvalidRefreshTokenException,
    );
  });

  it.each([
    ['unknown', null],
    ['revoked without replacement', row({ revokedAt: new Date() })],
    ['expired', row({ expiresAt: new Date(Date.now() - 1000) })],
  ])('should reject a %s token', async (_case, found) => {
    manager.findOne.mockResolvedValue(found);

    await expect(service.rotate(await sign('refresh'))).rejects.toThrow(
      InvalidRefreshTokenException,
    );
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('should revoke the family when a replaced token is presented', async () => {
    manager.findOne.mockResolvedValue(
      row({ revokedAt: new Date(), replacedById: 'next' }),
    );

    await expect(service.rotate(await sign('refresh'))).rejects.toThrow(
      TokenReuseDetectedException,
    );
    expect(manager.update).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ familyId: 'family' }),
      expect.anything(),
    );
  });
});

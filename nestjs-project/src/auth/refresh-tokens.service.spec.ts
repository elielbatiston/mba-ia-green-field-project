import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { UsersService } from '../users/users.service';
import authConfig from './auth.config';
import { RefreshToken } from './entities/refresh-token.entity';
import { InvalidRefreshTokenException } from './invalid-refresh-token.exception';
import jwtConfig from './jwt/jwt.config';
import { RefreshTokensService } from './refresh-tokens.service';
import { TokenReuseDetectedException } from './token-reuse-detected.exception';

describe('RefreshTokensService', () => {
  const secret = 'r'.repeat(32);
  const claims = { sub: 'user-1', jti: 'old', fam: 'family', typ: 'refresh' };
  const expiresAt = new Date((Math.floor(Date.now() / 1000) + 3600) * 1000);
  const row = (data: Partial<RefreshToken>) =>
    ({
      id: 'old',
      userId: 'user-1',
      familyId: 'family',
      expiresAt,
      revokedAt: null,
      replacedById: null,
      ...data,
    }) as RefreshToken;
  const rotatedRow = row({ revokedAt: new Date(), replacedById: 'new' });

  const manager = {
    findOne: jest.fn(),
    findOneByOrFail: jest.fn(),
    existsBy: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
  };
  let service: RefreshTokensService;
  let jwtService: JwtService;

  const sign = (payload: object = claims, key = secret) =>
    jwtService.signAsync(payload, { secret: key, expiresIn: 60 });

  /** The two `existsBy` questions are told apart by their criteria. */
  const answer = (graceExpired: boolean, familyActive: boolean) =>
    manager.existsBy.mockImplementation((_entity, where: object) =>
      Promise.resolve('familyId' in where ? familyActive : graceExpired),
    );

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ signOptions: { expiresIn: 900 } })],
      providers: [
        RefreshTokensService,
        {
          provide: DataSource,
          useValue: {
            transaction: (work: (m: typeof manager) => unknown) =>
              work(manager),
          },
        },
        {
          provide: UsersService,
          useValue: { lockById: () => Promise.resolve({ id: 'user-1' }) },
        },
        {
          provide: jwtConfig.KEY,
          useValue: { refreshSecret: secret, refreshTtl: 604800 },
        },
        { provide: authConfig.KEY, useValue: { refreshGraceTtl: 10 } },
      ],
    }).compile();
    service = moduleRef.get(RefreshTokensService);
    jwtService = moduleRef.get(JwtService);
  });

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it.each([
    ['a bad signature', () => sign(claims, 'x'.repeat(32))],
    ['another typ', () => sign({ ...claims, typ: 'access' })],
    ['an unknown jti', () => sign()],
  ])('should reject %s as invalid', async (_case, token) => {
    manager.findOne.mockResolvedValue(null);

    await expect(service.rotate(await token())).rejects.toThrow(
      InvalidRefreshTokenException,
    );
  });

  it('should reject a token revoked without a replacement', async () => {
    manager.findOne.mockResolvedValue(row({ revokedAt: new Date() }));

    await expect(service.rotate(await sign())).rejects.toThrow(
      InvalidRefreshTokenException,
    );
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('should revoke the family on reuse after the window', async () => {
    manager.findOne.mockResolvedValue(rotatedRow);
    answer(true, true);

    await expect(service.rotate(await sign())).rejects.toThrow(
      TokenReuseDetectedException,
    );
    expect(manager.update).toHaveBeenCalledWith(
      RefreshToken,
      expect.objectContaining({ familyId: 'family' }),
      expect.anything(),
    );
  });

  it('should reject a repeat within the window if the family is revoked', async () => {
    manager.findOne.mockResolvedValue(rotatedRow);
    answer(false, false);

    await expect(service.rotate(await sign())).rejects.toThrow(
      InvalidRefreshTokenException,
    );
    expect(manager.update).not.toHaveBeenCalled();
  });

  it('should treat a repeat as reuse once the successor was rotated', async () => {
    manager.findOne.mockResolvedValue(rotatedRow);
    manager.findOneByOrFail.mockResolvedValue(
      row({ id: 'new', revokedAt: new Date(), replacedById: 'newer' }),
    );
    answer(false, true);

    await expect(service.rotate(await sign())).rejects.toThrow(
      TokenReuseDetectedException,
    );
    expect(manager.update).toHaveBeenCalledTimes(1);
  });

  it('should return the successor on a repeat within the window', async () => {
    manager.findOne.mockResolvedValue(rotatedRow);
    manager.findOneByOrFail.mockResolvedValue(row({ id: 'new' }));
    answer(false, true);

    const result = await service.rotate(await sign());

    expect(result).toMatchObject({ userId: 'user-1', expiresAt });
    expect(jwtService.decode(result.token)).toMatchObject({
      jti: 'new',
      fam: 'family',
      typ: 'refresh',
      exp: expiresAt.getTime() / 1000,
    });
    expect(manager.insert).not.toHaveBeenCalled();
    expect(manager.update).not.toHaveBeenCalled();
  });
});

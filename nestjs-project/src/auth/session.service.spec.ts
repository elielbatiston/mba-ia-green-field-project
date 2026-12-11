import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { UsersService } from '../users/users.service';
import { EmailNotConfirmedException } from './email-not-confirmed.exception';
import { InvalidCredentialsException } from './invalid-credentials.exception';
import { AccessTokenService } from './jwt/access-token.service';
import jwtConfig from './jwt/jwt.config';
import { PasswordHasherService } from './password-hasher.service';
import { RefreshTokensService } from './refresh-tokens.service';
import { SessionService } from './session.service';

describe('SessionService', () => {
  let service: SessionService;

  const manager = {};
  const usersService = {
    findByEmailWithPassword: jest.fn(),
    lockById: jest.fn(),
  };
  const passwordHasher = { verify: jest.fn(), verifyDummy: jest.fn() };
  const accessTokenService = { sign: jest.fn() };
  const refreshTokensService = { issue: jest.fn() };

  const email = 'ana@mail.com';
  const password = '12345678';
  const user = {
    id: 'user-id',
    passwordHash: 'hash',
    emailConfirmedAt: new Date(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        SessionService,
        {
          provide: DataSource,
          useValue: {
            transaction: (work: (m: typeof manager) => Promise<unknown>) =>
              work(manager),
          },
        },
        { provide: UsersService, useValue: usersService },
        { provide: PasswordHasherService, useValue: passwordHasher },
        { provide: AccessTokenService, useValue: accessTokenService },
        { provide: RefreshTokensService, useValue: refreshTokensService },
        { provide: jwtConfig.KEY, useValue: { accessTtl: 900 } },
      ],
    }).compile();
    service = moduleRef.get(SessionService);
  });

  it('should verify a dummy hash and reject an unknown email', async () => {
    usersService.findByEmailWithPassword.mockResolvedValue(null);

    await expect(service.login(email, password)).rejects.toThrow(
      InvalidCredentialsException,
    );
    expect(passwordHasher.verifyDummy).toHaveBeenCalledWith(password);
    expect(refreshTokensService.issue).not.toHaveBeenCalled();
  });

  it.each([
    ['confirmed', user],
    ['unconfirmed', { ...user, emailConfirmedAt: null }],
  ])('should reject a wrong password of a %s user', async (_state, found) => {
    usersService.findByEmailWithPassword.mockResolvedValue(found);
    passwordHasher.verify.mockResolvedValue(false);

    await expect(service.login(email, password)).rejects.toThrow(
      InvalidCredentialsException,
    );
    expect(refreshTokensService.issue).not.toHaveBeenCalled();
  });

  it('should reject an unconfirmed user with the right password', async () => {
    usersService.findByEmailWithPassword.mockResolvedValue({
      ...user,
      emailConfirmedAt: null,
    });
    passwordHasher.verify.mockResolvedValue(true);

    await expect(service.login(email, password)).rejects.toThrow(
      EmailNotConfirmedException,
    );
    expect(refreshTokensService.issue).not.toHaveBeenCalled();
  });

  it('should reject a login whose password changed after it was verified', async () => {
    usersService.findByEmailWithPassword.mockResolvedValue(user);
    passwordHasher.verify.mockResolvedValue(true);
    usersService.lockById.mockResolvedValue(null);

    await expect(service.login(email, password)).rejects.toThrow(
      InvalidCredentialsException,
    );
    expect(refreshTokensService.issue).not.toHaveBeenCalled();
  });

  it('should open a session in a new token family', async () => {
    usersService.findByEmailWithPassword.mockResolvedValue(user);
    usersService.lockById.mockResolvedValue(user);
    passwordHasher.verify.mockResolvedValue(true);
    refreshTokensService.issue.mockResolvedValue({ token: 'refresh' });
    accessTokenService.sign.mockResolvedValue('access');

    const session = await service.login(email, password);

    expect(usersService.lockById).toHaveBeenCalledWith(manager, user.id, {
      passwordHash: user.passwordHash,
    });
    // No family id is passed, so `issue` starts one.
    expect(refreshTokensService.issue).toHaveBeenCalledWith(manager, user.id);
    expect(session).toEqual({
      tokens: { accessToken: 'access', tokenType: 'Bearer', expiresIn: 900 },
      refreshToken: 'refresh',
    });
  });
});

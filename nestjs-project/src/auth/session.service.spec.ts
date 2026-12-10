import { Test } from '@nestjs/testing';
import { UsersService } from '../users/users.service';
import {
  EmailNotConfirmedException,
  InvalidCredentialsException,
} from './auth.errors';
import { AccessTokenService } from './jwt/access-token.service';
import jwtConfig from './jwt/jwt.config';
import { PasswordHasherService } from './password-hasher.service';
import { RefreshTokensService } from './refresh-tokens.service';
import { SessionService } from './session.service';

describe('SessionService', () => {
  const users = { findByEmailWithPassword: jest.fn() };
  const hasher = { verify: jest.fn(), verifyDummy: jest.fn() };
  const refreshTokens = { issue: jest.fn() };
  let service: SessionService;

  const user = (emailConfirmedAt: Date | null) => ({
    id: 'user-id',
    passwordHash: 'hash',
    emailConfirmedAt,
  });

  beforeEach(async () => {
    jest.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        SessionService,
        { provide: UsersService, useValue: users },
        { provide: PasswordHasherService, useValue: hasher },
        {
          provide: AccessTokenService,
          useValue: { sign: jest.fn().mockResolvedValue('access') },
        },
        { provide: RefreshTokensService, useValue: refreshTokens },
        { provide: jwtConfig.KEY, useValue: { accessTtl: 900 } },
      ],
    }).compile();
    service = moduleRef.get(SessionService);
  });

  it('should spend a dummy verification on an unknown email', async () => {
    users.findByEmailWithPassword.mockResolvedValue(null);

    await expect(service.login('a@b.com', 'secret')).rejects.toThrow(
      InvalidCredentialsException,
    );
    expect(hasher.verifyDummy).toHaveBeenCalledWith('secret');
  });

  it('should reject a wrong password, even if unconfirmed', async () => {
    users.findByEmailWithPassword.mockResolvedValue(user(null));
    hasher.verify.mockResolvedValue(false);

    await expect(service.login('a@b.com', 'secret')).rejects.toThrow(
      InvalidCredentialsException,
    );
  });

  it('should block an unconfirmed user with the right password', async () => {
    users.findByEmailWithPassword.mockResolvedValue(user(null));
    hasher.verify.mockResolvedValue(true);

    await expect(service.login('a@b.com', 'secret')).rejects.toThrow(
      EmailNotConfirmedException,
    );
    expect(refreshTokens.issue).not.toHaveBeenCalled();
  });

  it('should open a session in a new family', async () => {
    users.findByEmailWithPassword.mockResolvedValue(user(new Date()));
    hasher.verify.mockResolvedValue(true);
    refreshTokens.issue.mockResolvedValue({ token: 'refresh' });

    await expect(service.login('a@b.com', 'secret')).resolves.toEqual({
      tokens: { accessToken: 'access', tokenType: 'Bearer', expiresIn: 900 },
      refreshToken: 'refresh',
    });
    // No family argument: the service generates a new one.
    expect(refreshTokens.issue).toHaveBeenCalledWith(undefined, 'user-id');
  });
});

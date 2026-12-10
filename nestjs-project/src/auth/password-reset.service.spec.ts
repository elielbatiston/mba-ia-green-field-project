import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { MailService } from '../mail/mail.service';
import { UsersService } from '../users/users.service';
import { ActionTokensService } from './action-tokens.service';
import { InvalidOrExpiredTokenException } from './auth.errors';
import { PasswordHasherService } from './password-hasher.service';
import { PasswordResetService } from './password-reset.service';
import { RefreshTokensService } from './refresh-tokens.service';

describe('PasswordResetService', () => {
  const users = { findByEmail: jest.fn(), updatePasswordHash: jest.fn() };
  const actionTokens = { issue: jest.fn(), consume: jest.fn() };
  const mail = { sendPasswordReset: jest.fn() };
  let service: PasswordResetService;

  beforeEach(async () => {
    jest.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        PasswordResetService,
        {
          provide: getDataSourceToken(),
          useValue: {
            transaction: (work: (manager: object) => unknown) => work({}),
          },
        },
        { provide: UsersService, useValue: users },
        { provide: ActionTokensService, useValue: actionTokens },
        { provide: RefreshTokensService, useValue: {} },
        { provide: PasswordHasherService, useValue: { hash: jest.fn() } },
        { provide: MailService, useValue: mail },
      ],
    }).compile();
    service = moduleRef.get(PasswordResetService);
  });

  it('should issue and send nothing for an unknown email', async () => {
    users.findByEmail.mockResolvedValue(null);

    await expect(service.requestReset('a@b.com')).resolves.toBeUndefined();

    expect(actionTokens.issue).not.toHaveBeenCalled();
    expect(mail.sendPasswordReset).not.toHaveBeenCalled();
  });

  it('should log and swallow a mail failure', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    users.findByEmail.mockResolvedValue({ id: 'id', email: 'a@b.com' });
    mail.sendPasswordReset.mockRejectedValue(new Error('smtp down'));

    await expect(service.requestReset('a@b.com')).resolves.toBeUndefined();

    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('should reject a token that cannot be consumed', async () => {
    actionTokens.consume.mockResolvedValue(null);

    await expect(service.reset('token', 'new-password')).rejects.toThrow(
      InvalidOrExpiredTokenException,
    );
    expect(users.updatePasswordHash).not.toHaveBeenCalled();
  });
});

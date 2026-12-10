import { Test } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { MailService } from '../mail/mail.service';
import { UsersService } from '../users/users.service';
import { ActionTokensService } from './action-tokens.service';
import { InvalidOrExpiredTokenException } from './auth.errors';
import { EmailConfirmationService } from './email-confirmation.service';

describe('EmailConfirmationService', () => {
  const users = { findByEmail: jest.fn(), markEmailConfirmed: jest.fn() };
  const actionTokens = { issue: jest.fn(), consume: jest.fn() };
  const mail = { sendEmailConfirmation: jest.fn() };
  let service: EmailConfirmationService;

  beforeEach(async () => {
    jest.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        EmailConfirmationService,
        {
          provide: getDataSourceToken(),
          useValue: {
            transaction: (work: (manager: object) => unknown) => work({}),
          },
        },
        { provide: UsersService, useValue: users },
        { provide: ActionTokensService, useValue: actionTokens },
        { provide: MailService, useValue: mail },
      ],
    }).compile();
    service = moduleRef.get(EmailConfirmationService);
  });

  it.each([
    ['unknown', null],
    ['already confirmed', { id: 'id', emailConfirmedAt: new Date() }],
  ])('should send nothing for an %s email', async (_case, found) => {
    users.findByEmail.mockResolvedValue(found);

    await expect(service.resend('ana@mail.com')).resolves.toBeUndefined();

    expect(actionTokens.issue).not.toHaveBeenCalled();
    expect(mail.sendEmailConfirmation).not.toHaveBeenCalled();
  });

  it('should issue and send a token to an unconfirmed user', async () => {
    users.findByEmail.mockResolvedValue({
      id: 'id',
      email: 'ana@mail.com',
      emailConfirmedAt: null,
    });
    actionTokens.issue.mockResolvedValue('raw-token');

    await service.resend('ana@mail.com');

    expect(mail.sendEmailConfirmation).toHaveBeenCalledWith(
      'ana@mail.com',
      'raw-token',
    );
  });

  it('should reject a token that cannot be consumed', async () => {
    actionTokens.consume.mockResolvedValue(null);

    await expect(service.confirm('token')).rejects.toThrow(
      InvalidOrExpiredTokenException,
    );
    expect(users.markEmailConfirmed).not.toHaveBeenCalled();
  });
});

import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { ChannelHandleUnavailableException } from '../channels/channels.errors';
import { ChannelsService } from '../channels/channels.service';
import { MailService } from '../mail/mail.service';
import { UsersService } from '../users/users.service';
import { ActionTokensService } from './action-tokens.service';
import { EmailAlreadyExistsException } from './auth.errors';
import { PasswordHasherService } from './password-hasher.service';
import { RegistrationService } from './registration.service';

describe('RegistrationService', () => {
  const user = {
    id: 'user-id',
    email: 'ana@mail.com',
    emailConfirmedAt: null,
    createdAt: new Date(),
  };
  const channel = { id: 'c', handle: 'ana', name: 'ana', description: null };
  const dto = { email: user.email, password: 'correct-horse' };

  const users = { create: jest.fn() };
  const channels = { createForUser: jest.fn() };
  const mail = { sendEmailConfirmation: jest.fn() };
  const dataSource = {
    transaction: jest.fn((work: (manager: object) => unknown) => work({})),
  };
  let service: RegistrationService;
  let warn: jest.SpyInstance;

  const violation = (constraint: string) =>
    new QueryFailedError(
      'INSERT',
      [],
      Object.assign(new Error('duplicate'), { code: '23505', constraint }),
    );

  beforeEach(async () => {
    jest.resetAllMocks();
    dataSource.transaction.mockImplementation((work) => work({}));
    users.create.mockResolvedValue(user);
    channels.createForUser.mockResolvedValue(channel);
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();

    const moduleRef = await Test.createTestingModule({
      providers: [
        RegistrationService,
        { provide: getDataSourceToken(), useValue: dataSource },
        { provide: UsersService, useValue: users },
        { provide: ChannelsService, useValue: channels },
        {
          provide: ActionTokensService,
          useValue: { issue: jest.fn().mockResolvedValue('raw-token') },
        },
        {
          provide: PasswordHasherService,
          useValue: { hash: jest.fn().mockResolvedValue('hash') },
        },
        { provide: MailService, useValue: mail },
      ],
    }).compile();
    service = moduleRef.get(RegistrationService);
  });

  afterEach(() => warn.mockRestore());

  it('should map the email unique violation', async () => {
    users.create.mockRejectedValue(violation('UQ_users_email'));

    await expect(service.register(dto)).rejects.toThrow(
      EmailAlreadyExistsException,
    );
    expect(mail.sendEmailConfirmation).not.toHaveBeenCalled();
  });

  it('should retry the transaction after losing a handle race', async () => {
    channels.createForUser.mockRejectedValueOnce(
      violation('UQ_channels_handle'),
    );

    await expect(service.register(dto)).resolves.toMatchObject({
      id: user.id,
    });
    expect(dataSource.transaction).toHaveBeenCalledTimes(2);
  });

  it('should give up after 5 retries', async () => {
    channels.createForUser.mockRejectedValue(violation('UQ_channels_handle'));

    await expect(service.register(dto)).rejects.toThrow(
      ChannelHandleUnavailableException,
    );
    expect(dataSource.transaction).toHaveBeenCalledTimes(6);
  });

  it('should log a mail failure without the token and still resolve', async () => {
    mail.sendEmailConfirmation.mockRejectedValue(
      Object.assign(new Error('smtp down raw-token'), { code: 'ESOCKET' }),
    );

    await expect(service.register(dto)).resolves.toMatchObject({
      id: user.id,
    });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(user.id));
    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('raw-token'));
  });
});

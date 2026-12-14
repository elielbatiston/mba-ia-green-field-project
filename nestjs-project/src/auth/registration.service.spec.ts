import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import { DataSource, EntityManager } from 'typeorm';
import { queryFailed } from '../../test/utils/query-failed';
import { CHANNELS_HANDLE_CONSTRAINT } from '../channels/channels.constants';
import { ChannelsService } from '../channels/channels.service';
import { USERS_EMAIL_CONSTRAINT } from '../users/users.constants';
import { UsersService } from '../users/users.service';
import { ActionTokensService } from './action-tokens.service';
import { REGISTRATION_HANDLE_RETRIES } from './auth.constants';
import {
  AUTH_MAIL_EVENTS,
  ConfirmationRequestedEvent,
} from './events/auth-mail.events';
import { PasswordHasherService } from './password-hasher.service';
import { RegistrationService } from './registration.service';

describe('RegistrationService', () => {
  const dto = { email: 'ana@mail.com', password: 'secret-password' };
  const user = {
    id: 'user-id',
    email: dto.email,
    emailConfirmedAt: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
  };
  const channel = {
    id: 'channel-id',
    handle: 'ana',
    name: 'ana',
    description: null,
  };
  const manager = {} as EntityManager;
  const steps: string[] = [];

  const dataSource = { transaction: jest.fn() };
  const usersService = { create: jest.fn() };
  const channelsService = { createForUser: jest.fn() };
  const actionTokensService = { issue: jest.fn() };
  const passwordHasher = { hash: jest.fn() };
  const eventEmitter = { emit: jest.fn() };
  let service: RegistrationService;

  const uniqueViolation = (constraint: string) =>
    queryFailed('23505', constraint);

  beforeEach(async () => {
    jest.resetAllMocks();
    steps.length = 0;
    dataSource.transaction.mockImplementation(
      async (work: (manager: EntityManager) => Promise<unknown>) => {
        const result = await work(manager);
        steps.push('commit');
        return result;
      },
    );
    passwordHasher.hash.mockResolvedValue('password-hash');
    usersService.create.mockResolvedValue(user);
    channelsService.createForUser.mockResolvedValue(channel);
    actionTokensService.issue.mockResolvedValue('raw-token');
    eventEmitter.emit.mockImplementation(() => steps.push('publish'));

    const moduleRef = await Test.createTestingModule({
      providers: [
        RegistrationService,
        { provide: DataSource, useValue: dataSource },
        { provide: UsersService, useValue: usersService },
        { provide: ChannelsService, useValue: channelsService },
        { provide: ActionTokensService, useValue: actionTokensService },
        { provide: PasswordHasherService, useValue: passwordHasher },
        { provide: EventEmitter2, useValue: eventEmitter },
      ],
    }).compile();
    service = moduleRef.get(RegistrationService);
  });

  it('should publish the confirmation event only after the commit', async () => {
    await service.register(dto);

    expect(steps).toEqual(['commit', 'publish']);
    expect(eventEmitter.emit).toHaveBeenCalledWith(
      AUTH_MAIL_EVENTS.confirmationRequested,
      new ConfirmationRequestedEvent(user.id, user.email, 'raw-token'),
    );
  });

  it('should not publish the event when the transaction fails', async () => {
    const failure = new Error('connection lost');
    actionTokensService.issue.mockRejectedValue(failure);

    await expect(service.register(dto)).rejects.toBe(failure);

    expect(eventEmitter.emit).not.toHaveBeenCalled();
  });

  it('should map an email unique violation to EMAIL_ALREADY_EXISTS', async () => {
    usersService.create.mockRejectedValue(
      uniqueViolation(USERS_EMAIL_CONSTRAINT),
    );

    await expect(service.register(dto)).rejects.toMatchObject({
      code: 'EMAIL_ALREADY_EXISTS',
    });

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
  });

  it('should retry the transaction after a handle unique violation', async () => {
    channelsService.createForUser.mockRejectedValueOnce(
      uniqueViolation(CHANNELS_HANDLE_CONSTRAINT),
    );

    await expect(service.register(dto)).resolves.toMatchObject({
      id: user.id,
      channel: { handle: 'ana' },
    });

    expect(dataSource.transaction).toHaveBeenCalledTimes(2);
    expect(passwordHasher.hash).toHaveBeenCalledTimes(1);
  });

  it('should give up after the last handle retry', async () => {
    channelsService.createForUser.mockRejectedValue(
      uniqueViolation(CHANNELS_HANDLE_CONSTRAINT),
    );

    await expect(service.register(dto)).rejects.toMatchObject({
      code: 'CHANNEL_HANDLE_UNAVAILABLE',
    });

    expect(dataSource.transaction).toHaveBeenCalledTimes(
      REGISTRATION_HANDLE_RETRIES + 1,
    );
  });
});

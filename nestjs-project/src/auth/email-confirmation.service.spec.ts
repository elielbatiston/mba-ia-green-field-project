import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import { DataSource, EntityManager } from 'typeorm';
import { UsersService } from '../users/users.service';
import { ActionTokensService } from './action-tokens.service';
import { EmailConfirmationService } from './email-confirmation.service';
import { UserActionTokenType } from './entities/user-action-token.entity';
import {
  AUTH_MAIL_EVENTS,
  ConfirmationRequestedEvent,
} from './events/auth-mail.events';

describe('EmailConfirmationService', () => {
  const user = {
    id: 'user-id',
    email: 'ana@mail.com',
    emailConfirmedAt: null,
  };
  const manager = {} as EntityManager;

  const dataSource = { transaction: jest.fn() };
  const usersService = {
    findByEmail: jest.fn(),
    markEmailConfirmed: jest.fn(),
  };
  const actionTokensService = { issue: jest.fn(), consume: jest.fn() };
  const eventEmitter = { emit: jest.fn() };
  let service: EmailConfirmationService;

  beforeEach(async () => {
    jest.resetAllMocks();
    dataSource.transaction.mockImplementation(
      (work: (manager: EntityManager) => Promise<unknown>) => work(manager),
    );

    const moduleRef = await Test.createTestingModule({
      providers: [
        EmailConfirmationService,
        { provide: DataSource, useValue: dataSource },
        { provide: UsersService, useValue: usersService },
        { provide: ActionTokensService, useValue: actionTokensService },
        { provide: EventEmitter2, useValue: eventEmitter },
      ],
    }).compile();
    service = moduleRef.get(EmailConfirmationService);
  });

  describe('confirm', () => {
    it('should throw INVALID_OR_EXPIRED_TOKEN when the token is not usable', async () => {
      actionTokensService.consume.mockResolvedValue(null);

      await expect(service.confirm('raw-token')).rejects.toMatchObject({
        code: 'INVALID_OR_EXPIRED_TOKEN',
      });

      expect(usersService.markEmailConfirmed).not.toHaveBeenCalled();
    });
  });

  describe('resend', () => {
    it.each([
      ['unknown', null],
      ['already confirmed', { ...user, emailConfirmedAt: new Date() }],
    ])('should do nothing for an %s email', async (_case, found) => {
      usersService.findByEmail.mockResolvedValue(found);

      await expect(service.resend(user.email)).resolves.toBeUndefined();

      expect(actionTokensService.issue).not.toHaveBeenCalled();
      expect(eventEmitter.emit).not.toHaveBeenCalled();
    });

    it('should issue a token and publish the event for an unconfirmed user', async () => {
      usersService.findByEmail.mockResolvedValue(user);
      actionTokensService.issue.mockResolvedValue('raw-token');

      await expect(service.resend(user.email)).resolves.toBeUndefined();

      expect(actionTokensService.issue).toHaveBeenCalledWith(
        manager,
        user.id,
        UserActionTokenType.EMAIL_CONFIRMATION,
      );
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        AUTH_MAIL_EVENTS.confirmationRequested,
        new ConfirmationRequestedEvent(user.id, user.email, 'raw-token'),
      );
    });
  });
});

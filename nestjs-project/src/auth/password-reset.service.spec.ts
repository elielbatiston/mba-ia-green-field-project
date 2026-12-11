import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import { DataSource, EntityManager } from 'typeorm';
import { UsersService } from '../users/users.service';
import { ActionTokensService } from './action-tokens.service';
import { UserActionTokenType } from './entities/user-action-token.entity';
import {
  AUTH_MAIL_EVENTS,
  PasswordResetRequestedEvent,
} from './events/auth-mail.events';
import { PasswordHasherService } from './password-hasher.service';
import { PasswordResetService } from './password-reset.service';
import { RefreshTokensService } from './refresh-tokens.service';

describe('PasswordResetService', () => {
  const user = { id: 'user-id', email: 'ana@mail.com' };
  const manager = {} as EntityManager;

  const dataSource = { transaction: jest.fn() };
  const usersService = {
    findByEmail: jest.fn(),
    updatePasswordHash: jest.fn(),
    markEmailConfirmed: jest.fn(),
  };
  const actionTokensService = { issue: jest.fn(), consume: jest.fn() };
  const passwordHasher = { hash: jest.fn() };
  const refreshTokensService = { revokeAllForUser: jest.fn() };
  const eventEmitter = { emit: jest.fn() };
  const commit = jest.fn();
  let service: PasswordResetService;

  beforeEach(async () => {
    jest.resetAllMocks();
    dataSource.transaction.mockImplementation(
      async (work: (manager: EntityManager) => Promise<unknown>) => {
        const result = await work(manager);
        commit();
        return result;
      },
    );

    const moduleRef = await Test.createTestingModule({
      providers: [
        PasswordResetService,
        { provide: DataSource, useValue: dataSource },
        { provide: UsersService, useValue: usersService },
        { provide: ActionTokensService, useValue: actionTokensService },
        { provide: PasswordHasherService, useValue: passwordHasher },
        { provide: RefreshTokensService, useValue: refreshTokensService },
        { provide: EventEmitter2, useValue: eventEmitter },
      ],
    }).compile();
    service = moduleRef.get(PasswordResetService);
  });

  describe('requestReset', () => {
    it('should issue no token and publish no event for an unknown email', async () => {
      usersService.findByEmail.mockResolvedValue(null);

      await expect(service.requestReset(user.email)).resolves.toBeUndefined();

      expect(actionTokensService.issue).not.toHaveBeenCalled();
      expect(eventEmitter.emit).not.toHaveBeenCalled();
    });

    it('should publish the event after the commit for a known email', async () => {
      usersService.findByEmail.mockResolvedValue(user);
      actionTokensService.issue.mockResolvedValue('raw-token');

      await expect(service.requestReset(user.email)).resolves.toBeUndefined();

      expect(actionTokensService.issue).toHaveBeenCalledWith(
        manager,
        user.id,
        UserActionTokenType.PASSWORD_RESET,
      );
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        AUTH_MAIL_EVENTS.passwordResetRequested,
        new PasswordResetRequestedEvent(user.id, user.email, 'raw-token'),
      );
      expect(commit.mock.invocationCallOrder[0]).toBeLessThan(
        eventEmitter.emit.mock.invocationCallOrder[0],
      );
    });
  });

  describe('reset', () => {
    it('should throw INVALID_OR_EXPIRED_TOKEN when the token is not usable', async () => {
      actionTokensService.consume.mockResolvedValue(null);

      await expect(
        service.reset('raw-token', 'new-password'),
      ).rejects.toMatchObject({ code: 'INVALID_OR_EXPIRED_TOKEN' });

      expect(usersService.updatePasswordHash).not.toHaveBeenCalled();
      expect(refreshTokensService.revokeAllForUser).not.toHaveBeenCalled();
    });
  });
});

import { setImmediate as flushListeners } from 'timers/promises';
import { Logger } from '@nestjs/common';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { MailService } from '../../mail/mail.service';
import {
  AUTH_MAIL_EVENTS,
  ConfirmationRequestedEvent,
  PasswordResetRequestedEvent,
} from './auth-mail.events';
import { AuthMailListener } from './auth-mail.listener';

describe('AuthMailListener', () => {
  let module: TestingModule;
  let emitter: EventEmitter2;
  let warn: jest.SpyInstance;
  const mailService = {
    sendEmailConfirmation: jest.fn(),
    sendPasswordReset: jest.fn(),
  };

  const cases = [
    {
      event: AUTH_MAIL_EVENTS.confirmationRequested,
      Payload: ConfirmationRequestedEvent,
      send: mailService.sendEmailConfirmation,
      other: mailService.sendPasswordReset,
    },
    {
      event: AUTH_MAIL_EVENTS.passwordResetRequested,
      Payload: PasswordResetRequestedEvent,
      send: mailService.sendPasswordReset,
      other: mailService.sendEmailConfirmation,
    },
  ];

  beforeEach(async () => {
    jest.resetAllMocks();
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    module = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot()],
      providers: [
        AuthMailListener,
        { provide: MailService, useValue: mailService },
      ],
    }).compile();
    // Listeners are subscribed on application bootstrap.
    await module.init();
    emitter = module.get(EventEmitter2);
  });

  afterEach(async () => {
    await module.close();
    jest.restoreAllMocks();
  });

  it.each(cases)(
    'should send the matching email for $event outside the publisher call',
    async ({ event, Payload, send, other }) => {
      emitter.emit(event, new Payload('user-1', 'a@b.com', 'raw-token'));
      expect(send).not.toHaveBeenCalled();
      await flushListeners();

      expect(send).toHaveBeenCalledWith('a@b.com', 'raw-token');
      expect(other).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
    },
  );

  it.each(cases)(
    'should log a send failure of $event without the token or the address',
    async ({ event, Payload, send }) => {
      send.mockRejectedValue(
        Object.assign(new Error('550 <a@b.com> raw-token rejected'), {
          code: 'EENVELOPE',
        }),
      );

      expect(() =>
        emitter.emit(event, new Payload('user-1', 'a@b.com', 'raw-token')),
      ).not.toThrow();
      await flushListeners();

      expect(warn).toHaveBeenCalledTimes(1);
      const logged = JSON.stringify(warn.mock.calls[0]);
      expect(logged).toContain('user-1');
      expect(logged).toContain('EENVELOPE');
      expect(logged).not.toContain('raw-token');
      expect(logged).not.toContain('a@b.com');
    },
  );
});

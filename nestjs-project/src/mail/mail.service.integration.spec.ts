import { Test, TestingModule } from '@nestjs/testing';
import {
  clearMailbox,
  extractToken,
  waitForMessageTo,
} from '../../test/utils/mailpit';
import appConfig from '../config/app.config';
import { MailModule } from './mail.module';
import { MailService } from './mail.service';

describe('MailService (integration)', () => {
  let module: TestingModule;
  let mailService: MailService;
  const { frontendUrl } = appConfig();

  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [MailModule],
    }).compile();
    mailService = module.get(MailService);
  });

  beforeEach(async () => {
    await clearMailbox();
  });

  afterAll(async () => {
    await module.close();
  });

  it('should deliver the confirmation email with its link and validity', async () => {
    await mailService.sendEmailConfirmation('a@b.com', 'abc');

    const message = await waitForMessageTo('a@b.com');
    expect(message.To.map((to) => to.Address)).toEqual(['a@b.com']);
    expect(message.Subject).toBe('Confirm your StreamTube account');
    expect(message.HTML).toContain(`${frontendUrl}/confirm-email?token=abc`);
    expect(message.HTML).toContain('expires in 24 hours');
    expect(extractToken(message)).toBe('abc');
  });

  it('should deliver the password reset email with its link and validity', async () => {
    await mailService.sendPasswordReset('a@b.com', 'abc');

    const message = await waitForMessageTo('a@b.com');
    expect(message.To.map((to) => to.Address)).toEqual(['a@b.com']);
    expect(message.Subject).toBe('Reset your StreamTube password');
    expect(message.HTML).toContain(`${frontendUrl}/reset-password?token=abc`);
    expect(message.HTML).toContain('expires in 1 hour');
    expect(extractToken(message)).toBe('abc');
  });
});

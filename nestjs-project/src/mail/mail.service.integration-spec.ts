import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { clearMailbox, waitForMessageTo } from '../../test/utils/mailpit';
import appConfig from '../config/app.config';
import { MailModule } from './mail.module';
import { MailService } from './mail.service';

describe('MailService (integration)', () => {
  let moduleRef: TestingModule;
  let mailService: MailService;
  const { frontendUrl } = appConfig();
  const recipient = 'ana@mail.com';

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [appConfig],
        }),
        MailModule,
      ],
    }).compile();
    mailService = moduleRef.get(MailService);
  });

  beforeEach(clearMailbox);

  afterAll(async () => {
    await moduleRef.close();
  });

  it('should deliver the confirmation e-mail with its link', async () => {
    await mailService.sendEmailConfirmation(recipient, 'abc');

    const message = await waitForMessageTo(recipient);
    expect(message.To[0].Address).toBe(recipient);
    expect(message.Subject).toBe('Confirm your StreamTube account');
    expect(message.HTML).toContain(`${frontendUrl}/confirm-email?token=abc`);
    expect(message.HTML).toContain('24 hours');
  });

  it('should deliver the password reset e-mail with its link', async () => {
    await mailService.sendPasswordReset(recipient, 'abc');

    const message = await waitForMessageTo(recipient);
    expect(message.Subject).toBe('Reset your StreamTube password');
    expect(message.HTML).toContain(`${frontendUrl}/reset-password?token=abc`);
    expect(message.HTML).toContain('1 hour');
  });
});

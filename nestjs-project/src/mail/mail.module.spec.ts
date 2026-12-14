import { Test } from '@nestjs/testing';
import { MailerService } from '@nestjs-modules/mailer';
import { MailModule } from './mail.module';
import { MailService } from './mail.service';

describe('MailModule', () => {
  it('should compile with the mail namespace and MailerModule.forRootAsync', async () => {
    const module = await Test.createTestingModule({
      imports: [MailModule],
    }).compile();

    expect(module.get(MailService)).toBeInstanceOf(MailService);
    expect(module.get(MailerService, { strict: false })).toBeInstanceOf(
      MailerService,
    );

    await module.close();
  });
});

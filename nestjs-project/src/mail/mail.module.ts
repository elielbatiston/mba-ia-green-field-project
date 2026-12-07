import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvironmentVariables } from '../config/env.validation';
import { MAIL_SENDER, type MailSender } from './mail-sender';
import { SmtpMailSender } from './smtp-mail-sender';

@Module({
  providers: [
    {
      provide: MAIL_SENDER,
      inject: [ConfigService],
      useFactory: (
        config: ConfigService<EnvironmentVariables, true>,
      ): MailSender =>
        new SmtpMailSender({
          host: config.get('SMTP_HOST', { infer: true }),
          port: config.get('SMTP_PORT', { infer: true }),
          user: config.get('SMTP_USER', { infer: true }) || undefined,
          password: config.get('SMTP_PASSWORD', { infer: true }) || undefined,
          from: config.get('MAIL_FROM', { infer: true }),
        }),
    },
  ],
  exports: [MAIL_SENDER],
})
export class MailModule {}

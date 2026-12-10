import { MailerService } from '@nestjs-modules/mailer';
import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import appConfig from '../config/app.config';

@Injectable()
export class MailService {
  constructor(
    private readonly mailer: MailerService,
    @Inject(appConfig.KEY)
    private readonly app: ConfigType<typeof appConfig>,
  ) {}

  async sendEmailConfirmation(to: string, rawToken: string): Promise<void> {
    await this.mailer.sendMail({
      to,
      subject: 'Confirm your StreamTube account',
      template: 'email-confirmation',
      context: {
        link: this.buildLink('confirm-email', rawToken),
        validity: '24 hours',
      },
    });
  }

  async sendPasswordReset(to: string, rawToken: string): Promise<void> {
    await this.mailer.sendMail({
      to,
      subject: 'Reset your StreamTube password',
      template: 'password-reset',
      context: {
        link: this.buildLink('reset-password', rawToken),
        validity: '1 hour',
      },
    });
  }

  private buildLink(route: string, token: string): string {
    const base = this.app.frontendUrl.replace(/\/+$/, '');
    return `${base}/${route}?token=${encodeURIComponent(token)}`;
  }
}

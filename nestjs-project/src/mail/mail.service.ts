import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { MailerService } from '@nestjs-modules/mailer';
import appConfig from '../config/app.config';

@Injectable()
export class MailService {
  constructor(
    private readonly mailerService: MailerService,
    @Inject(appConfig.KEY)
    private readonly app: ConfigType<typeof appConfig>,
  ) {}

  async sendEmailConfirmation(to: string, rawToken: string): Promise<void> {
    await this.mailerService.sendMail({
      to,
      subject: 'Confirm your StreamTube account',
      template: 'email-confirmation',
      context: {
        link: this.buildLink('confirm-email', rawToken),
        expiresIn: '24 hours',
      },
    });
  }

  async sendPasswordReset(to: string, rawToken: string): Promise<void> {
    await this.mailerService.sendMail({
      to,
      subject: 'Reset your StreamTube password',
      template: 'password-reset',
      context: {
        link: this.buildLink('reset-password', rawToken),
        expiresIn: '1 hour',
      },
    });
  }

  private buildLink(route: string, rawToken: string): string {
    const token = encodeURIComponent(rawToken);
    return `${this.app.frontendUrl}/${route}?token=${token}`;
  }
}

import { Inject, Injectable } from '@nestjs/common';
import { AUTH_OPTIONS, type AuthOptions } from '../auth.options';
import { MAIL_SENDER, type MailSender } from '../../mail/mail-sender';

/** Monta e envia os e-mails transacionais de conta. */
@Injectable()
export class AccountMailer {
  constructor(
    @Inject(MAIL_SENDER) private readonly mailSender: MailSender,
    @Inject(AUTH_OPTIONS) private readonly options: AuthOptions,
  ) {}

  sendEmailConfirmation(to: string, token: string): Promise<void> {
    const link = this.buildLink('/confirm-email', token);

    return this.mailSender.send({
      to,
      subject: 'Confirme seu cadastro no StreamTube',
      text: [
        'Olá!',
        '',
        'Para ativar sua conta, acesse o link abaixo:',
        link,
        '',
        'Se você não criou esta conta, ignore esta mensagem.',
      ].join('\n'),
    });
  }

  sendPasswordReset(to: string, token: string): Promise<void> {
    const link = this.buildLink('/reset-password', token);

    return this.mailSender.send({
      to,
      subject: 'Redefinição de senha no StreamTube',
      text: [
        'Olá!',
        '',
        'Recebemos um pedido para redefinir a sua senha. Acesse o link abaixo para criar uma nova:',
        link,
        '',
        'Se você não fez este pedido, ignore esta mensagem; sua senha continua a mesma.',
      ].join('\n'),
    });
  }

  private buildLink(path: string, token: string): string {
    return `${this.options.appUrl}${path}?token=${encodeURIComponent(token)}`;
  }
}

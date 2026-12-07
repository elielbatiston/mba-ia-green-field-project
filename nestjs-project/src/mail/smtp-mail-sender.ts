import nodemailer, { type Transporter } from 'nodemailer';
import { MailMessage, type MailSender } from './mail-sender';

export interface SmtpMailOptions {
  host: string;
  port: number;
  user?: string;
  password?: string;
  from: string;
}

/** Adaptador SMTP (nodemailer). O transporter pode ser injetado para testes. */
export class SmtpMailSender implements MailSender {
  private readonly transporter: Transporter;

  constructor(
    private readonly options: SmtpMailOptions,
    transporter?: Transporter,
  ) {
    this.transporter =
      transporter ??
      nodemailer.createTransport({
        host: options.host,
        port: options.port,
        secure: false,
        auth: options.user
          ? { user: options.user, pass: options.password ?? '' }
          : undefined,
      });
  }

  async send(message: MailMessage): Promise<void> {
    await this.transporter.sendMail({
      from: this.options.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
    });
  }
}

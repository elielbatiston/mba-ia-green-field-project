export const MAIL_SENDER = Symbol('MAIL_SENDER');

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

/** Porta de envio de e-mails transacionais. */
export interface MailSender {
  send(message: MailMessage): Promise<void>;
}

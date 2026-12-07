import { Clock } from '../../src/common/clock/clock';
import { MailMessage, MailSender } from '../../src/mail/mail-sender';

/** Relógio controlável para testar expiração sem esperar em tempo real. */
export class FakeClock implements Clock {
  private current: number;

  constructor(start: Date = new Date('2030-01-01T12:00:00.000Z')) {
    this.current = start.getTime();
  }

  now(): Date {
    return new Date(this.current);
  }

  advance(ms: number): void {
    this.current += ms;
  }
}

/** Captura os e-mails enviados em memória. */
export class FakeMailSender implements MailSender {
  readonly sent: MailMessage[] = [];

  async send(message: MailMessage): Promise<void> {
    this.sent.push(message);
  }

  messagesTo(to: string): MailMessage[] {
    return this.sent.filter((message) => message.to === to);
  }

  /** Extrai o token do último link enviado ao destinatário para o caminho informado. */
  tokenFor(to: string, path: '/confirm-email' | '/reset-password'): string {
    const matching = this.messagesTo(to).filter((message) =>
      message.text.includes(`${path}?token=`),
    );
    const last = matching[matching.length - 1];
    if (!last) {
      throw new Error(`Nenhum e-mail com link ${path} enviado para ${to}`);
    }

    const match = /token=([^\s]+)/.exec(last.text);
    if (!match?.[1]) {
      throw new Error('Link sem token no e-mail');
    }
    return decodeURIComponent(match[1]);
  }
}

import nodemailer from 'nodemailer';
import { SmtpMailSender } from './smtp-mail-sender';

jest.mock('nodemailer', () => ({
  __esModule: true,
  default: { createTransport: jest.fn() },
}));

describe('SmtpMailSender', () => {
  const createTransport = nodemailer.createTransport as unknown as jest.Mock;

  beforeEach(() => {
    createTransport.mockReset();
  });

  it('envia a mensagem com o remetente configurado', async () => {
    const sendMail = jest.fn().mockResolvedValue({});
    const sender = new SmtpMailSender(
      { host: 'mailpit', port: 1025, from: 'StreamTube <no-reply@x.com>' },
      {
        sendMail,
      } as never,
    );

    await sender.send({ to: 'ana@example.com', subject: 'Oi', text: 'Corpo' });

    expect(sendMail).toHaveBeenCalledWith({
      from: 'StreamTube <no-reply@x.com>',
      to: 'ana@example.com',
      subject: 'Oi',
      text: 'Corpo',
    });
  });

  it('propaga falhas do transporte', async () => {
    const sender = new SmtpMailSender({ host: 'h', port: 1, from: 'f' }, {
      sendMail: jest.fn().mockRejectedValue(new Error('SMTP fora do ar')),
    } as never);

    await expect(
      sender.send({ to: 't', subject: 's', text: 'x' }),
    ).rejects.toThrow('SMTP fora do ar');
  });

  it('cria o transporte sem autenticação quando não há usuário (Mailpit)', () => {
    createTransport.mockReturnValue({ sendMail: jest.fn() });

    new SmtpMailSender({ host: 'mailpit', port: 1025, from: 'f' });

    expect(createTransport).toHaveBeenCalledWith({
      host: 'mailpit',
      port: 1025,
      secure: false,
      auth: undefined,
    });
  });

  it('cria o transporte com credenciais quando informadas', () => {
    createTransport.mockReturnValue({ sendMail: jest.fn() });

    new SmtpMailSender({
      host: 'smtp.x.com',
      port: 587,
      user: 'u',
      password: 'p',
      from: 'f',
    });

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ auth: { user: 'u', pass: 'p' } }),
    );
  });

  it('usa senha vazia quando há usuário sem senha', () => {
    createTransport.mockReturnValue({ sendMail: jest.fn() });

    new SmtpMailSender({ host: 'h', port: 1, user: 'u', from: 'f' });

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ auth: { user: 'u', pass: '' } }),
    );
  });
});

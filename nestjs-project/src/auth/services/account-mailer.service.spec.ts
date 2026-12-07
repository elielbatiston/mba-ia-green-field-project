import { AccountMailer } from './account-mailer.service';
import { FakeMailSender } from '../../../test/support/fakes';
import { UNIT_AUTH_OPTIONS } from '../../../test/support/unit-fixtures';

describe('AccountMailer', () => {
  it('envia o link de confirmação com o token codificado na URL', async () => {
    const mail = new FakeMailSender();
    const mailer = new AccountMailer(mail, UNIT_AUTH_OPTIONS);

    await mailer.sendEmailConfirmation('ana@example.com', 'abc+/=def');

    expect(mail.sent[0]).toMatchObject({
      to: 'ana@example.com',
      subject: expect.stringContaining('Confirme'),
    });
    expect(mail.sent[0].text).toContain(
      'http://localhost:3001/confirm-email?token=abc%2B%2F%3Ddef',
    );
  });

  it('envia o link de redefinição de senha apontando para a página do frontend', async () => {
    const mail = new FakeMailSender();
    const mailer = new AccountMailer(mail, UNIT_AUTH_OPTIONS);

    await mailer.sendPasswordReset('ana@example.com', 'token123');

    expect(mail.sent[0].subject).toContain('Redefinição de senha');
    expect(mail.sent[0].text).toContain(
      'http://localhost:3001/reset-password?token=token123',
    );
  });

  it('propaga falhas do envio', async () => {
    const mail = new FakeMailSender();
    jest.spyOn(mail, 'send').mockRejectedValueOnce(new Error('falha'));
    const mailer = new AccountMailer(mail, UNIT_AUTH_OPTIONS);

    await expect(mailer.sendEmailConfirmation('a@b.com', 't')).rejects.toThrow(
      'falha',
    );
  });
});

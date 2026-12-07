import { ChannelNameUnavailableError } from '../../channels/channels.errors';
import { EmailAlreadyRegisteredError } from '../../users/users.errors';
import {
  AuthFixtures,
  createAuthFixtures,
} from '../../../test/support/unit-fixtures';
import { ActionTokenType } from '../entities/user-action-token.entity';
import { RegistrationService } from './registration.service';

describe('RegistrationService', () => {
  let fx: AuthFixtures;
  let service: RegistrationService;

  beforeEach(() => {
    fx = createAuthFixtures();
    service = fx.registration;
  });

  it('cria usuário não confirmado, canal com o prefixo do e-mail e token de confirmação', async () => {
    await service.register({
      email: 'Ana.Silva@Example.com',
      password: 'Senha123',
    });

    const user = fx.db.findUserByEmail('ana.silva@example.com');
    expect(user).toBeDefined();
    expect(user?.isEmailConfirmed).toBe(false);
    expect(user?.passwordHash).toMatch(/^\$argon2id\$/);

    const channel = [...fx.db.channels.values()][0];
    expect(channel).toMatchObject({ userId: user?.id, name: 'ana.silva' });

    const [token] = [...fx.db.actionTokens.values()];
    expect(token).toMatchObject({
      userId: user?.id,
      type: ActionTokenType.EMAIL_CONFIRMATION,
    });
  });

  it('envia o e-mail de confirmação para o endereço normalizado', async () => {
    await service.register({
      email: '  Ana@Example.com ',
      password: 'Senha123',
    });

    expect(fx.mail.messagesTo('ana@example.com')).toHaveLength(1);
    expect(fx.mail.sent[0].text).toContain('/confirm-email?token=');
  });

  it('lança EmailAlreadyRegisteredError e não envia e-mail quando o e-mail já existe', async () => {
    await service.register({ email: 'ana@example.com', password: 'Senha123' });
    fx.mail.sent.length = 0;

    await expect(
      service.register({ email: 'ANA@example.com', password: 'Outra456' }),
    ).rejects.toBeInstanceOf(EmailAlreadyRegisteredError);
    expect(fx.mail.sent).toHaveLength(0);
    expect(fx.db.users.size).toBe(1);
  });

  it('gera nome de canal distinto para prefixos iguais em domínios diferentes', async () => {
    await service.register({ email: 'ana@one.com', password: 'Senha123' });
    await service.register({ email: 'ana@two.com', password: 'Senha123' });

    const names = [...fx.db.channels.values()]
      .map((channel) => channel.name)
      .sort();
    expect(names).toEqual(['ana', 'ana-2']);
  });

  it('não grava a senha em texto puro', async () => {
    await service.register({ email: 'ana@example.com', password: 'Senha123' });

    expect(JSON.stringify([...fx.db.users.values()])).not.toContain('Senha123');
  });

  it('mantém a conta criada quando o envio do e-mail falha (usuário pode reenviar)', async () => {
    jest
      .spyOn(fx.mail, 'send')
      .mockRejectedValueOnce(new Error('SMTP indisponível'));

    await expect(
      service.register({ email: 'ana@example.com', password: 'Senha123' }),
    ).rejects.toThrow('SMTP indisponível');

    expect(fx.db.findUserByEmail('ana@example.com')).toBeDefined();
    expect(fx.db.channels.size).toBe(1);
  });

  it('propaga ChannelNameUnavailableError se a persistência detectar colisão de canal', async () => {
    jest
      .spyOn(fx.users, 'create')
      .mockRejectedValueOnce(new ChannelNameUnavailableError());

    await expect(
      service.register({ email: 'ana@example.com', password: 'Senha123' }),
    ).rejects.toBeInstanceOf(ChannelNameUnavailableError);
    expect(fx.mail.sent).toHaveLength(0);
  });
});

import {
  AuthFixtures,
  createAuthFixtures,
  UNIT_AUTH_OPTIONS,
} from '../../../test/support/unit-fixtures';
import { InvalidActionTokenError } from '../auth.errors';
import { ActionTokenType } from '../entities/user-action-token.entity';
import { AccountRecoveryService } from './account-recovery.service';

const PASSWORD = 'Senha123';
const NEW_PASSWORD = 'NovaSenha456';
const MINUTE_MS = 60_000;

describe('AccountRecoveryService', () => {
  let fx: AuthFixtures;
  let service: AccountRecoveryService;

  async function registerUser(email = 'ana@example.com'): Promise<string> {
    await fx.registration.register({ email, password: PASSWORD });
    return fx.db.findUserByEmail(email)?.id as string;
  }

  async function registerConfirmedUser(
    email = 'ana@example.com',
  ): Promise<string> {
    const id = await registerUser(email);
    await service.confirmEmail(fx.mail.tokenFor(email, '/confirm-email'));
    return id;
  }

  beforeEach(() => {
    fx = createAuthFixtures();
    service = fx.recovery;
  });

  describe('confirmEmail', () => {
    it('marca o e-mail como confirmado com o instante atual', async () => {
      await registerUser();

      await service.confirmEmail(
        fx.mail.tokenFor('ana@example.com', '/confirm-email'),
      );

      expect(
        fx.db.findUserByEmail('ana@example.com')?.emailConfirmedAt,
      ).toEqual(fx.clock.now());
    });

    it('invalida o link anterior ao reenviar e confirma com o novo', async () => {
      const id = await registerUser();
      const first = fx.mail.tokenFor('ana@example.com', '/confirm-email');
      await service.resendEmailConfirmation('ana@example.com');
      const second = fx.mail.tokenFor('ana@example.com', '/confirm-email');

      await expect(service.confirmEmail(first)).rejects.toBeInstanceOf(
        InvalidActionTokenError,
      );
      await service.confirmEmail(second);

      expect(fx.db.users.get(id)?.isEmailConfirmed).toBe(true);
    });

    it('não altera a data de confirmação se a conta já estava confirmada', async () => {
      const id = await registerConfirmedUser();
      const confirmedAt = fx.db.users.get(id)?.emailConfirmedAt;
      // Token válido emitido diretamente, para uma conta que já está confirmada.
      const extra = await fx.actionTokens.issue({
        userId: id,
        type: ActionTokenType.EMAIL_CONFIRMATION,
        ttlMs: UNIT_AUTH_OPTIONS.emailConfirmationTtlMs,
      });
      fx.clock.advance(5000);

      await service.confirmEmail(extra);

      expect(fx.db.users.get(id)?.emailConfirmedAt).toEqual(confirmedAt);
    });

    it('lança InvalidActionTokenError se o usuário do token não existe mais', async () => {
      const id = await registerUser();
      const token = fx.mail.tokenFor('ana@example.com', '/confirm-email');
      fx.db.users.delete(id);

      await expect(service.confirmEmail(token)).rejects.toBeInstanceOf(
        InvalidActionTokenError,
      );
    });

    it('não aceita token de redefinição de senha', async () => {
      await registerConfirmedUser();
      await service.requestPasswordReset('ana@example.com');
      const resetToken = fx.mail.tokenFor('ana@example.com', '/reset-password');

      await expect(service.confirmEmail(resetToken)).rejects.toBeInstanceOf(
        InvalidActionTokenError,
      );
    });
  });

  describe('resendEmailConfirmation', () => {
    it('envia novo e-mail de confirmação para conta pendente', async () => {
      await registerUser();

      await service.resendEmailConfirmation('ANA@example.com');

      expect(fx.mail.messagesTo('ana@example.com')).toHaveLength(2);
    });

    it('não envia nada para e-mail desconhecido', async () => {
      await service.resendEmailConfirmation('ninguem@example.com');

      expect(fx.mail.sent).toHaveLength(0);
    });

    it('não envia nada para conta já confirmada', async () => {
      await registerConfirmedUser();
      const before = fx.mail.sent.length;

      await service.resendEmailConfirmation('ana@example.com');

      expect(fx.mail.sent).toHaveLength(before);
    });
  });

  describe('requestPasswordReset', () => {
    it('envia link de redefinição com validade de 60 minutos', async () => {
      await registerConfirmedUser();

      await service.requestPasswordReset('ana@example.com');

      const token = [...fx.db.actionTokens.values()].find(
        (item) => item.type === ActionTokenType.PASSWORD_RESET,
      );
      expect(token?.expiresAt.getTime()).toBe(
        fx.clock.now().getTime() + UNIT_AUTH_OPTIONS.passwordResetTtlMs,
      );
      expect(fx.mail.messagesTo('ana@example.com').at(-1)?.subject).toContain(
        'Redefinição',
      );
    });

    it('não envia nada para conta não confirmada', async () => {
      await registerUser();
      const before = fx.mail.sent.length;

      await service.requestPasswordReset('ana@example.com');

      expect(fx.mail.sent).toHaveLength(before);
    });

    it('não envia nada para e-mail desconhecido', async () => {
      await service.requestPasswordReset('ninguem@example.com');

      expect(fx.mail.sent).toHaveLength(0);
    });
  });

  describe('resetPassword', () => {
    it('troca o hash da senha, consome o token e revoga todas as sessões', async () => {
      await registerConfirmedUser();
      const { refreshToken } = await fx.session.login({
        email: 'ana@example.com',
        password: PASSWORD,
      });
      const hashBefore = fx.db.findUserByEmail('ana@example.com')?.passwordHash;
      await service.requestPasswordReset('ana@example.com');
      const token = fx.mail.tokenFor('ana@example.com', '/reset-password');

      await service.resetPassword(token, NEW_PASSWORD);

      const user = fx.db.findUserByEmail('ana@example.com');
      expect(user?.passwordHash).not.toBe(hashBefore);
      expect(
        await fx.passwordHasher.verify(user?.passwordHash ?? '', NEW_PASSWORD),
      ).toBe(true);
      expect(user?.updatedAt).toEqual(fx.clock.now());
      expect(
        [...fx.db.refreshTokens.values()].every(
          (item) => item.revokedAt !== null,
        ),
      ).toBe(true);
      await expect(fx.session.refresh(refreshToken)).rejects.toThrow();
    });

    it('rejeita token expirado sem alterar a senha', async () => {
      await registerConfirmedUser();
      const hashBefore = fx.db.findUserByEmail('ana@example.com')?.passwordHash;
      await service.requestPasswordReset('ana@example.com');
      const token = fx.mail.tokenFor('ana@example.com', '/reset-password');
      fx.clock.advance(60 * MINUTE_MS);

      await expect(
        service.resetPassword(token, NEW_PASSWORD),
      ).rejects.toBeInstanceOf(InvalidActionTokenError);
      expect(fx.db.findUserByEmail('ana@example.com')?.passwordHash).toBe(
        hashBefore,
      );
    });

    it('lança InvalidActionTokenError se o usuário do token não existe mais', async () => {
      const id = await registerConfirmedUser();
      await service.requestPasswordReset('ana@example.com');
      const token = fx.mail.tokenFor('ana@example.com', '/reset-password');
      fx.db.users.delete(id);

      await expect(
        service.resetPassword(token, NEW_PASSWORD),
      ).rejects.toBeInstanceOf(InvalidActionTokenError);
    });
  });
});

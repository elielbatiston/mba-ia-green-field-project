import { hashToken } from '../../common/security/tokens';
import {
  AuthFixtures,
  createAuthFixtures,
  UNIT_AUTH_OPTIONS,
} from '../../../test/support/unit-fixtures';
import {
  EmailNotConfirmedError,
  InvalidCredentialsError,
  InvalidRefreshTokenError,
} from '../auth.errors';
import { SessionService } from './session.service';

const PASSWORD = 'Senha123';
const DAY_MS = 24 * 60 * 60 * 1000;

describe('SessionService', () => {
  let fx: AuthFixtures;
  let service: SessionService;

  /** Cria e confirma um usuário diretamente pelo serviço de cadastro e confirmação. */
  async function createConfirmedUser(
    email = 'ana@example.com',
  ): Promise<string> {
    await fx.registration.register({ email, password: PASSWORD });
    const token = fx.mail.tokenFor(email, '/confirm-email');
    await fx.recovery.confirmEmail(token);
    return fx.db.findUserByEmail(email)?.id as string;
  }

  beforeEach(() => {
    fx = createAuthFixtures();
    service = fx.session;
  });

  describe('login', () => {
    it('emite access token JWT HS256 com sub e refresh token persistido como hash', async () => {
      const userId = await createConfirmedUser();

      const tokens = await service.login({
        email: 'ana@example.com',
        password: PASSWORD,
      });

      expect(tokens.tokenType).toBe('Bearer');
      expect(tokens.expiresIn).toBe(UNIT_AUTH_OPTIONS.accessTokenTtlSeconds);
      expect(fx.jwt.decode(tokens.accessToken)).toMatchObject({ sub: userId });

      const [stored] = [...fx.db.refreshTokens.values()];
      expect(stored.tokenHash).toBe(hashToken(tokens.refreshToken));
      expect(stored.userId).toBe(userId);
      expect(stored.expiresAt.getTime()).toBe(
        fx.clock.now().getTime() + UNIT_AUTH_OPTIONS.refreshTokenTtlMs,
      );
    });

    it('normaliza o e-mail informado', async () => {
      await createConfirmedUser();

      await expect(
        service.login({ email: ' ANA@Example.com ', password: PASSWORD }),
      ).resolves.toBeDefined();
    });

    it('lança InvalidCredentialsError para senha incorreta', async () => {
      await createConfirmedUser();

      await expect(
        service.login({ email: 'ana@example.com', password: 'Errada999' }),
      ).rejects.toBeInstanceOf(InvalidCredentialsError);
    });

    it('lança InvalidCredentialsError para usuário inexistente, executando verificação de hash', async () => {
      const verifySpy = jest.spyOn(fx.passwordHasher, 'verify');
      const placeholderSpy = jest.spyOn(fx.passwordHasher, 'placeholderHash');

      await expect(
        service.login({ email: 'ninguem@example.com', password: PASSWORD }),
      ).rejects.toBeInstanceOf(InvalidCredentialsError);
      expect(placeholderSpy).toHaveBeenCalled();
      expect(verifySpy).toHaveBeenCalledTimes(1);
    });

    it('lança EmailNotConfirmedError quando a senha está certa mas o e-mail não foi confirmado', async () => {
      await fx.registration.register({
        email: 'ana@example.com',
        password: PASSWORD,
      });

      await expect(
        service.login({ email: 'ana@example.com', password: PASSWORD }),
      ).rejects.toBeInstanceOf(EmailNotConfirmedError);
      expect(fx.db.refreshTokens.size).toBe(0);
    });
  });

  describe('refresh', () => {
    it('rotaciona: revoga o token atual e emite um novo da mesma família', async () => {
      await createConfirmedUser();
      const first = await service.login({
        email: 'ana@example.com',
        password: PASSWORD,
      });

      const rotated = await service.refresh(first.refreshToken);

      expect(rotated.refreshToken).not.toBe(first.refreshToken);
      const tokens = [...fx.db.refreshTokens.values()];
      expect(tokens).toHaveLength(2);
      expect(new Set(tokens.map((token) => token.familyId)).size).toBe(1);
      expect(tokens.filter((token) => token.revokedAt !== null)).toHaveLength(
        1,
      );
    });

    it('lança InvalidRefreshTokenError sem token', async () => {
      await expect(service.refresh(undefined)).rejects.toBeInstanceOf(
        InvalidRefreshTokenError,
      );
      await expect(service.refresh('')).rejects.toBeInstanceOf(
        InvalidRefreshTokenError,
      );
    });

    it('lança InvalidRefreshTokenError para token desconhecido', async () => {
      await expect(service.refresh('desconhecido')).rejects.toBeInstanceOf(
        InvalidRefreshTokenError,
      );
    });

    it('detecta reuso: revoga a família inteira quando um token revogado é apresentado', async () => {
      await createConfirmedUser();
      const first = await service.login({
        email: 'ana@example.com',
        password: PASSWORD,
      });
      const second = await service.refresh(first.refreshToken);

      await expect(service.refresh(first.refreshToken)).rejects.toBeInstanceOf(
        InvalidRefreshTokenError,
      );

      await expect(service.refresh(second.refreshToken)).rejects.toBeInstanceOf(
        InvalidRefreshTokenError,
      );
    });

    it('trata perda de corrida na rotação como reuso e revoga a família', async () => {
      await createConfirmedUser();
      const { refreshToken } = await service.login({
        email: 'ana@example.com',
        password: PASSWORD,
      });
      jest
        .spyOn(fx.refreshTokens, 'revokeIfActive')
        .mockResolvedValueOnce(false);

      await expect(service.refresh(refreshToken)).rejects.toBeInstanceOf(
        InvalidRefreshTokenError,
      );
      expect(
        [...fx.db.refreshTokens.values()].every(
          (token) => token.revokedAt !== null,
        ),
      ).toBe(true);
    });

    it('rejeita token expirado sem revogar a família', async () => {
      await createConfirmedUser();
      const { refreshToken } = await service.login({
        email: 'ana@example.com',
        password: PASSWORD,
      });
      fx.clock.advance(7 * DAY_MS);

      await expect(service.refresh(refreshToken)).rejects.toBeInstanceOf(
        InvalidRefreshTokenError,
      );
      expect([...fx.db.refreshTokens.values()][0].revokedAt).toBeNull();
    });

    it('rejeita quando o usuário não existe mais', async () => {
      const userId = await createConfirmedUser();
      const { refreshToken } = await service.login({
        email: 'ana@example.com',
        password: PASSWORD,
      });
      fx.db.users.delete(userId);

      await expect(service.refresh(refreshToken)).rejects.toBeInstanceOf(
        InvalidRefreshTokenError,
      );
    });

    it('rejeita quando a conta não está mais confirmada', async () => {
      const userId = await createConfirmedUser();
      const { refreshToken } = await service.login({
        email: 'ana@example.com',
        password: PASSWORD,
      });
      const user = fx.db.users.get(userId);
      if (user) {
        user.emailConfirmedAt = null;
      }

      await expect(service.refresh(refreshToken)).rejects.toBeInstanceOf(
        InvalidRefreshTokenError,
      );
    });
  });

  describe('logout', () => {
    it('revoga o refresh token informado', async () => {
      await createConfirmedUser();
      const { refreshToken } = await service.login({
        email: 'ana@example.com',
        password: PASSWORD,
      });

      await service.logout(refreshToken);

      expect([...fx.db.refreshTokens.values()][0].revokedAt).toEqual(
        fx.clock.now(),
      );
    });

    it('é no-op sem token ou com token desconhecido', async () => {
      await expect(service.logout(undefined)).resolves.toBeUndefined();
      await expect(service.logout('desconhecido')).resolves.toBeUndefined();
    });

    it('não altera o timestamp de revogação de token já revogado', async () => {
      await createConfirmedUser();
      const { refreshToken } = await service.login({
        email: 'ana@example.com',
        password: PASSWORD,
      });
      await service.logout(refreshToken);
      const firstRevocation = [...fx.db.refreshTokens.values()][0].revokedAt;

      fx.clock.advance(1000);
      await service.logout(refreshToken);

      expect([...fx.db.refreshTokens.values()][0].revokedAt).toEqual(
        firstRevocation,
      );
    });
  });
});

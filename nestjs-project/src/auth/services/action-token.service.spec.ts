import { InvalidActionTokenError } from '../auth.errors';
import { ActionTokenType } from '../entities/user-action-token.entity';
import { hashToken } from '../../common/security/tokens';
import {
  createAuthFixtures,
  AuthFixtures,
} from '../../../test/support/unit-fixtures';
import { ActionTokenService } from './action-token.service';

describe('ActionTokenService', () => {
  let fx: AuthFixtures;
  let service: ActionTokenService;
  const HOUR_MS = 60 * 60 * 1000;

  beforeEach(() => {
    fx = createAuthFixtures();
    service = fx.actionTokens;
  });

  describe('issue', () => {
    it('retorna o token em texto puro e persiste apenas o hash', async () => {
      const raw = await service.issue({
        userId: 'u1',
        type: ActionTokenType.EMAIL_CONFIRMATION,
        ttlMs: HOUR_MS,
      });

      const stored = [...fx.db.actionTokens.values()];
      expect(stored).toHaveLength(1);
      expect(stored[0].tokenHash).toBe(hashToken(raw));
      expect(JSON.stringify(stored)).not.toContain(raw);
    });

    it('define a expiração a partir do relógio e do TTL informado', async () => {
      await service.issue({
        userId: 'u1',
        type: ActionTokenType.PASSWORD_RESET,
        ttlMs: HOUR_MS,
      });

      const [token] = [...fx.db.actionTokens.values()];
      expect(token.expiresAt.getTime()).toBe(
        fx.clock.now().getTime() + HOUR_MS,
      );
      expect(token.consumedAt).toBeNull();
    });

    it('invalida tokens anteriores não usados do mesmo tipo', async () => {
      const first = await service.issue({
        userId: 'u1',
        type: ActionTokenType.PASSWORD_RESET,
        ttlMs: HOUR_MS,
      });
      await service.issue({
        userId: 'u1',
        type: ActionTokenType.PASSWORD_RESET,
        ttlMs: HOUR_MS,
      });

      await expect(
        service.consume(first, ActionTokenType.PASSWORD_RESET),
      ).rejects.toBeInstanceOf(InvalidActionTokenError);
    });

    it('não invalida tokens de outro tipo nem de outro usuário', async () => {
      const confirmation = await service.issue({
        userId: 'u1',
        type: ActionTokenType.EMAIL_CONFIRMATION,
        ttlMs: HOUR_MS,
      });
      await service.issue({
        userId: 'u1',
        type: ActionTokenType.PASSWORD_RESET,
        ttlMs: HOUR_MS,
      });
      await service.issue({
        userId: 'u2',
        type: ActionTokenType.EMAIL_CONFIRMATION,
        ttlMs: HOUR_MS,
      });

      await expect(
        service.consume(confirmation, ActionTokenType.EMAIL_CONFIRMATION),
      ).resolves.toBe('u1');
    });
  });

  describe('consume', () => {
    it('retorna o id do usuário e marca o token como consumido', async () => {
      const raw = await service.issue({
        userId: 'u1',
        type: ActionTokenType.EMAIL_CONFIRMATION,
        ttlMs: HOUR_MS,
      });

      await expect(
        service.consume(raw, ActionTokenType.EMAIL_CONFIRMATION),
      ).resolves.toBe('u1');
      expect([...fx.db.actionTokens.values()][0].consumedAt).toEqual(
        fx.clock.now(),
      );
    });

    it('rejeita token já consumido', async () => {
      const raw = await service.issue({
        userId: 'u1',
        type: ActionTokenType.EMAIL_CONFIRMATION,
        ttlMs: HOUR_MS,
      });
      await service.consume(raw, ActionTokenType.EMAIL_CONFIRMATION);

      await expect(
        service.consume(raw, ActionTokenType.EMAIL_CONFIRMATION),
      ).rejects.toBeInstanceOf(InvalidActionTokenError);
    });

    it('rejeita token expirado e aceita no último instante válido', async () => {
      const expiring = await service.issue({
        userId: 'u1',
        type: ActionTokenType.EMAIL_CONFIRMATION,
        ttlMs: HOUR_MS,
      });
      fx.clock.advance(HOUR_MS);

      await expect(
        service.consume(expiring, ActionTokenType.EMAIL_CONFIRMATION),
      ).rejects.toBeInstanceOf(InvalidActionTokenError);

      const valid = await service.issue({
        userId: 'u2',
        type: ActionTokenType.EMAIL_CONFIRMATION,
        ttlMs: HOUR_MS,
      });
      fx.clock.advance(HOUR_MS - 1);
      await expect(
        service.consume(valid, ActionTokenType.EMAIL_CONFIRMATION),
      ).resolves.toBe('u2');
    });

    it('rejeita token de outro tipo', async () => {
      const raw = await service.issue({
        userId: 'u1',
        type: ActionTokenType.EMAIL_CONFIRMATION,
        ttlMs: HOUR_MS,
      });

      await expect(
        service.consume(raw, ActionTokenType.PASSWORD_RESET),
      ).rejects.toBeInstanceOf(InvalidActionTokenError);
    });

    it('rejeita token desconhecido', async () => {
      await expect(
        service.consume('desconhecido', ActionTokenType.PASSWORD_RESET),
      ).rejects.toBeInstanceOf(InvalidActionTokenError);
    });

    it('rejeita quando a troca do consumo perde uma corrida (já consumido por outra requisição)', async () => {
      const raw = await service.issue({
        userId: 'u1',
        type: ActionTokenType.EMAIL_CONFIRMATION,
        ttlMs: HOUR_MS,
      });
      jest
        .spyOn(fx.actionTokensRepository, 'markConsumed')
        .mockResolvedValueOnce(false);

      await expect(
        service.consume(raw, ActionTokenType.EMAIL_CONFIRMATION),
      ).rejects.toBeInstanceOf(InvalidActionTokenError);
    });
  });
});

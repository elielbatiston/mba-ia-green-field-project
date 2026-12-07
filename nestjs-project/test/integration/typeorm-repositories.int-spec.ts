import { DataSource } from 'typeorm';
import { Channel } from '../../src/channels/channel.entity';
import { ChannelNameUnavailableError } from '../../src/channels/channels.errors';
import { TypeOrmChannelsRepository } from '../../src/channels/typeorm-channels.repository';
import { RefreshToken } from '../../src/auth/entities/refresh-token.entity';
import {
  ActionTokenType,
  UserActionToken,
} from '../../src/auth/entities/user-action-token.entity';
import { TypeOrmActionTokensRepository } from '../../src/auth/repositories/typeorm-action-tokens.repository';
import { TypeOrmRefreshTokensRepository } from '../../src/auth/repositories/typeorm-refresh-tokens.repository';
import { User } from '../../src/users/user.entity';
import { EmailAlreadyRegisteredError } from '../../src/users/users.errors';
import { TypeOrmUsersRepository } from '../../src/users/typeorm-users.repository';
import { createIntegrationDataSource } from '../support/int-database';

const NOW = new Date('2030-01-01T10:00:00.000Z');
const HOUR_MS = 3_600_000;

describe('repositórios TypeORM contra PostgreSQL real', () => {
  let dataSource: DataSource;
  let users: TypeOrmUsersRepository;
  let channels: TypeOrmChannelsRepository;
  let actionTokens: TypeOrmActionTokensRepository;
  let refreshTokens: TypeOrmRefreshTokensRepository;

  beforeAll(async () => {
    dataSource = createIntegrationDataSource();
    await dataSource.initialize();
    await dataSource.runMigrations();

    users = new TypeOrmUsersRepository(dataSource);
    channels = new TypeOrmChannelsRepository(dataSource);
    actionTokens = new TypeOrmActionTokensRepository(dataSource);
    refreshTokens = new TypeOrmRefreshTokensRepository(dataSource);
  });

  beforeEach(async () => {
    await dataSource.query('TRUNCATE TABLE "users" RESTART IDENTITY CASCADE');
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      await dataSource.destroy();
    }
  });

  function newUser(email = 'ana@example.com'): User {
    return User.create({ email, passwordHash: '$argon2id$hash', now: NOW });
  }

  function newChannel(userId: string, name = 'ana'): Channel {
    return Channel.create({ userId, name, now: NOW });
  }

  describe('TypeOrmUsersRepository', () => {
    it('persiste usuário e canal juntos e os recupera', async () => {
      const user = newUser();
      await users.create(user, newChannel(user.id));

      const found = await users.findByEmail('ana@example.com');

      expect(found).toMatchObject({
        id: user.id,
        email: 'ana@example.com',
        emailConfirmedAt: null,
      });
      expect(found?.isEmailConfirmed).toBe(false);
      await expect(channels.findByUserId(user.id)).resolves.toMatchObject({
        name: 'ana',
      });
    });

    it('retorna null para id e e-mail inexistentes', async () => {
      await expect(
        users.findById('00000000-0000-4000-8000-000000000000'),
      ).resolves.toBeNull();
      await expect(
        users.findByEmail('ninguem@example.com'),
      ).resolves.toBeNull();
    });

    it('lança EmailAlreadyRegisteredError na violação de unicidade do e-mail', async () => {
      const first = newUser();
      await users.create(first, newChannel(first.id, 'ana'));

      const duplicate = newUser();
      await expect(
        users.create(duplicate, newChannel(duplicate.id, 'outro')),
      ).rejects.toBeInstanceOf(EmailAlreadyRegisteredError);
    });

    it('lança ChannelNameUnavailableError e faz rollback do usuário (transação atômica)', async () => {
      const first = newUser('ana@one.com');
      await users.create(first, newChannel(first.id, 'ana'));

      const second = newUser('ana@two.com');
      await expect(
        users.create(second, newChannel(second.id, 'ana')),
      ).rejects.toBeInstanceOf(ChannelNameUnavailableError);

      // O usuário não deve ter sido persistido sem o canal.
      await expect(users.findByEmail('ana@two.com')).resolves.toBeNull();
      const count = await dataSource.query(
        'SELECT count(*)::int AS total FROM "users"',
      );
      expect(count[0].total).toBe(1);
    });

    it('persiste a confirmação de e-mail e a troca de senha via save', async () => {
      const user = newUser();
      await users.create(user, newChannel(user.id));

      const loaded = await users.findById(user.id);
      loaded?.confirmEmail(NOW);
      loaded?.changePasswordHash(
        '$argon2id$novo',
        new Date(NOW.getTime() + 1000),
      );
      await users.save(loaded as User);

      const reloaded = await users.findById(user.id);
      expect(reloaded?.isEmailConfirmed).toBe(true);
      expect(reloaded?.emailConfirmedAt?.getTime()).toBe(NOW.getTime());
      expect(reloaded?.passwordHash).toBe('$argon2id$novo');
    });
  });

  describe('TypeOrmChannelsRepository', () => {
    it('informa se o nome está ocupado', async () => {
      const user = newUser();
      await users.create(user, newChannel(user.id, 'ana'));

      await expect(channels.isNameTaken('ana')).resolves.toBe(true);
      await expect(channels.isNameTaken('bia')).resolves.toBe(false);
    });

    it('retorna null quando o usuário não tem canal', async () => {
      await expect(
        channels.findByUserId('00000000-0000-4000-8000-000000000000'),
      ).resolves.toBeNull();
    });
  });

  describe('TypeOrmActionTokensRepository', () => {
    async function seedUser(): Promise<string> {
      const user = newUser();
      await users.create(user, newChannel(user.id));
      return user.id;
    }

    function token(
      userId: string,
      tokenHash: string,
      type = ActionTokenType.EMAIL_CONFIRMATION,
    ) {
      return UserActionToken.create({
        userId,
        type,
        tokenHash,
        ttlMs: HOUR_MS,
        now: NOW,
      });
    }

    it('encontra o token pelo hash e pelo tipo', async () => {
      const userId = await seedUser();
      await actionTokens.insert(token(userId, 'hash-1'));

      await expect(
        actionTokens.findByHash('hash-1', ActionTokenType.EMAIL_CONFIRMATION),
      ).resolves.toMatchObject({
        userId,
      });
      await expect(
        actionTokens.findByHash('hash-1', ActionTokenType.PASSWORD_RESET),
      ).resolves.toBeNull();
    });

    it('rejeita hash duplicado (unicidade)', async () => {
      const userId = await seedUser();
      await actionTokens.insert(token(userId, 'dup'));

      await expect(actionTokens.insert(token(userId, 'dup'))).rejects.toThrow();
    });

    it('invalida somente os tokens não usados do mesmo usuário e tipo', async () => {
      const userId = await seedUser();
      await actionTokens.insert(token(userId, 'confirm-old'));
      await actionTokens.insert(
        token(userId, 'reset-1', ActionTokenType.PASSWORD_RESET),
      );

      await actionTokens.invalidateUnused(
        userId,
        ActionTokenType.EMAIL_CONFIRMATION,
        NOW,
      );

      const confirm = await actionTokens.findByHash(
        'confirm-old',
        ActionTokenType.EMAIL_CONFIRMATION,
      );
      const reset = await actionTokens.findByHash(
        'reset-1',
        ActionTokenType.PASSWORD_RESET,
      );
      expect(confirm?.consumedAt).toEqual(NOW);
      expect(reset?.consumedAt).toBeNull();
    });

    it('consome o token uma única vez, mesmo com requisições concorrentes', async () => {
      const userId = await seedUser();
      const entity = token(userId, 'race');
      await actionTokens.insert(entity);

      const results = await Promise.all(
        Array.from({ length: 10 }, () =>
          actionTokens.markConsumed(entity.id, NOW),
        ),
      );

      expect(results.filter(Boolean)).toHaveLength(1);
    });

    it('remove o token quando o usuário é excluído (ON DELETE CASCADE)', async () => {
      const userId = await seedUser();
      await actionTokens.insert(token(userId, 'cascade'));

      await dataSource.query('DELETE FROM "users" WHERE id = $1', [userId]);

      await expect(
        actionTokens.findByHash('cascade', ActionTokenType.EMAIL_CONFIRMATION),
      ).resolves.toBeNull();
    });
  });

  describe('TypeOrmRefreshTokensRepository', () => {
    async function seedUser(): Promise<string> {
      const user = newUser();
      await users.create(user, newChannel(user.id));
      return user.id;
    }

    function refresh(
      userId: string,
      tokenHash: string,
      familyId = 'fa0e7c1e-7b8a-4f3a-9c2b-000000000001',
    ) {
      return RefreshToken.create({
        userId,
        familyId,
        tokenHash,
        ttlMs: HOUR_MS,
        now: NOW,
      });
    }

    it('encontra o refresh token pelo hash', async () => {
      const userId = await seedUser();
      await refreshTokens.insert(refresh(userId, 'rt-1'));

      await expect(refreshTokens.findByHash('rt-1')).resolves.toMatchObject({
        userId,
        revokedAt: null,
      });
      await expect(refreshTokens.findByHash('nope')).resolves.toBeNull();
    });

    it('revoga um token ativo apenas uma vez, mesmo com requisições concorrentes', async () => {
      const userId = await seedUser();
      const entity = refresh(userId, 'rt-race');
      await refreshTokens.insert(entity);

      const results = await Promise.all(
        Array.from({ length: 10 }, () =>
          refreshTokens.revokeIfActive(entity.id, NOW),
        ),
      );

      expect(results.filter(Boolean)).toHaveLength(1);
    });

    it('revoga a família inteira sem afetar outras famílias', async () => {
      const userId = await seedUser();
      const familyA = 'fa0e7c1e-7b8a-4f3a-9c2b-00000000000a';
      const familyB = 'fa0e7c1e-7b8a-4f3a-9c2b-00000000000b';
      await refreshTokens.insert(refresh(userId, 'a1', familyA));
      await refreshTokens.insert(refresh(userId, 'a2', familyA));
      await refreshTokens.insert(refresh(userId, 'b1', familyB));

      await refreshTokens.revokeFamily(familyA, NOW);

      expect((await refreshTokens.findByHash('a1'))?.revokedAt).toEqual(NOW);
      expect((await refreshTokens.findByHash('a2'))?.revokedAt).toEqual(NOW);
      expect((await refreshTokens.findByHash('b1'))?.revokedAt).toBeNull();
    });

    it('revoga todos os tokens de um usuário', async () => {
      const userId = await seedUser();
      await refreshTokens.insert(
        refresh(userId, 'x1', 'fa0e7c1e-7b8a-4f3a-9c2b-00000000000c'),
      );
      await refreshTokens.insert(
        refresh(userId, 'x2', 'fa0e7c1e-7b8a-4f3a-9c2b-00000000000d'),
      );

      await refreshTokens.revokeAllForUser(userId, NOW);

      expect((await refreshTokens.findByHash('x1'))?.revokedAt).toEqual(NOW);
      expect((await refreshTokens.findByHash('x2'))?.revokedAt).toEqual(NOW);
    });

    it('remove os refresh tokens quando o usuário é excluído (ON DELETE CASCADE)', async () => {
      const userId = await seedUser();
      await refreshTokens.insert(refresh(userId, 'gone'));

      await dataSource.query('DELETE FROM "users" WHERE id = $1', [userId]);

      await expect(refreshTokens.findByHash('gone')).resolves.toBeNull();
    });
  });

  it('remove o canal quando o usuário é excluído (ON DELETE CASCADE)', async () => {
    const user = newUser();
    await users.create(user, newChannel(user.id, 'ana'));

    await dataSource.query('DELETE FROM "users" WHERE id = $1', [user.id]);

    await expect(channels.isNameTaken('ana')).resolves.toBe(false);
  });
});

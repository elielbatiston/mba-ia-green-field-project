import { Channel } from '../../src/channels/channel.entity';
import { ChannelsRepository } from '../../src/channels/channels.repository';
import { ChannelNameUnavailableError } from '../../src/channels/channels.errors';
import { RefreshToken } from '../../src/auth/entities/refresh-token.entity';
import {
  ActionTokenType,
  UserActionToken,
} from '../../src/auth/entities/user-action-token.entity';
import { ActionTokensRepository } from '../../src/auth/repositories/action-tokens.repository';
import { RefreshTokensRepository } from '../../src/auth/repositories/refresh-tokens.repository';
import { User } from '../../src/users/user.entity';
import { EmailAlreadyRegisteredError } from '../../src/users/users.errors';
import { UsersRepository } from '../../src/users/users.repository';

/** Copia superficial preservando o prototype (métodos de domínio continuam disponíveis). */
export function snapshot<T extends object>(value: T): T {
  return Object.assign(Object.create(Object.getPrototypeOf(value)), value) as T;
}

/** Armazenamento compartilhado pelos repositórios em memória (equivale ao banco). */
export class InMemoryDatabase {
  readonly users = new Map<string, User>();
  readonly channels = new Map<string, Channel>();
  readonly actionTokens = new Map<string, UserActionToken>();
  readonly refreshTokens = new Map<string, RefreshToken>();

  findUserByEmail(email: string): User | undefined {
    return [...this.users.values()].find((user) => user.email === email);
  }
}

export class InMemoryUsersRepository implements UsersRepository {
  constructor(private readonly db: InMemoryDatabase) {}

  async findById(id: string): Promise<User | null> {
    const user = this.db.users.get(id);
    return user ? snapshot(user) : null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const user = this.db.findUserByEmail(email);
    return user ? snapshot(user) : null;
  }

  async create(user: User, channel: Channel): Promise<void> {
    if (this.db.findUserByEmail(user.email)) {
      throw new EmailAlreadyRegisteredError();
    }
    if (
      [...this.db.channels.values()].some(
        (existing) => existing.name === channel.name,
      )
    ) {
      throw new ChannelNameUnavailableError();
    }
    this.db.users.set(user.id, snapshot(user));
    this.db.channels.set(channel.id, snapshot(channel));
  }

  async save(user: User): Promise<void> {
    this.db.users.set(user.id, snapshot(user));
  }
}

export class InMemoryChannelsRepository implements ChannelsRepository {
  constructor(private readonly db: InMemoryDatabase) {}

  async isNameTaken(name: string): Promise<boolean> {
    return [...this.db.channels.values()].some(
      (channel) => channel.name === name,
    );
  }

  async findByUserId(userId: string): Promise<Channel | null> {
    const channel = [...this.db.channels.values()].find(
      (item) => item.userId === userId,
    );
    return channel ? snapshot(channel) : null;
  }
}

export class InMemoryActionTokensRepository implements ActionTokensRepository {
  constructor(private readonly db: InMemoryDatabase) {}

  async insert(token: UserActionToken): Promise<void> {
    this.db.actionTokens.set(token.id, snapshot(token));
  }

  async findByHash(
    tokenHash: string,
    type: ActionTokenType,
  ): Promise<UserActionToken | null> {
    const token = [...this.db.actionTokens.values()].find(
      (item) => item.tokenHash === tokenHash && item.type === type,
    );
    return token ? snapshot(token) : null;
  }

  async invalidateUnused(
    userId: string,
    type: ActionTokenType,
    now: Date,
  ): Promise<void> {
    for (const token of this.db.actionTokens.values()) {
      if (
        token.userId === userId &&
        token.type === type &&
        token.consumedAt === null
      ) {
        token.consumedAt = now;
      }
    }
  }

  async markConsumed(id: string, now: Date): Promise<boolean> {
    const token = this.db.actionTokens.get(id);
    if (!token || token.consumedAt !== null) {
      return false;
    }
    token.consumedAt = now;
    return true;
  }
}

export class InMemoryRefreshTokensRepository implements RefreshTokensRepository {
  constructor(private readonly db: InMemoryDatabase) {}

  async insert(token: RefreshToken): Promise<void> {
    this.db.refreshTokens.set(token.id, snapshot(token));
  }

  async findByHash(tokenHash: string): Promise<RefreshToken | null> {
    const token = [...this.db.refreshTokens.values()].find(
      (item) => item.tokenHash === tokenHash,
    );
    return token ? snapshot(token) : null;
  }

  async revokeIfActive(id: string, now: Date): Promise<boolean> {
    const token = this.db.refreshTokens.get(id);
    if (!token || token.revokedAt !== null) {
      return false;
    }
    token.revokedAt = now;
    return true;
  }

  async revokeFamily(familyId: string, now: Date): Promise<void> {
    for (const token of this.db.refreshTokens.values()) {
      if (token.familyId === familyId && token.revokedAt === null) {
        token.revokedAt = now;
      }
    }
  }

  async revokeAllForUser(userId: string, now: Date): Promise<void> {
    for (const token of this.db.refreshTokens.values()) {
      if (token.userId === userId && token.revokedAt === null) {
        token.revokedAt = now;
      }
    }
  }
}

import { createHash, randomBytes } from 'crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, LessThan, Repository } from 'typeorm';
import authConfig from './auth.config';
import {
  UserActionToken,
  UserActionTokenType,
} from './entities/user-action-token.entity';

const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');

@Injectable()
export class ActionTokensService {
  constructor(
    @InjectRepository(UserActionToken)
    private readonly tokens: Repository<UserActionToken>,
    @Inject(authConfig.KEY)
    private readonly config: ConfigType<typeof authConfig>,
  ) {}

  /** Invalidates the earlier unused tokens of the type; returns the raw one. */
  async issue(
    manager: EntityManager | undefined,
    userId: string,
    type: UserActionTokenType,
  ): Promise<string> {
    const repository = this.repository(manager);
    await repository.delete({ userId, type, usedAt: IsNull() });

    const rawToken = randomBytes(32).toString('hex');
    await repository.insert({
      userId,
      type,
      tokenHash: sha256(rawToken),
      expiresAt: new Date(Date.now() + this.ttlSeconds(type) * 1000),
    });
    return rawToken;
  }

  /**
   * Marks the token as used in a single atomic UPDATE, so that concurrent
   * calls cannot both succeed. Returns its owner, or null.
   */
  async consume(
    manager: EntityManager | undefined,
    rawToken: string,
    type: UserActionTokenType,
  ): Promise<string | null> {
    const result = await this.repository(manager)
      .createQueryBuilder()
      .update(UserActionToken)
      .set({ usedAt: () => 'now()' })
      .where('token_hash = :hash', { hash: sha256(rawToken) })
      .andWhere('type = :type', { type })
      .andWhere('used_at IS NULL')
      .andWhere('expires_at > now()')
      .returning('user_id')
      .execute();
    const rows = result.raw as { user_id: string }[];
    return rows[0]?.user_id ?? null;
  }

  async deleteExpiredBefore(cutoff: Date): Promise<number> {
    const result = await this.tokens.delete({
      expiresAt: LessThan(cutoff),
    });
    return result.affected ?? 0;
  }

  private ttlSeconds(type: UserActionTokenType): number {
    return type === UserActionTokenType.EMAIL_CONFIRMATION
      ? this.config.confirmationTokenTtl
      : this.config.resetTokenTtl;
  }

  private repository(manager?: EntityManager): Repository<UserActionToken> {
    return manager ? manager.getRepository(UserActionToken) : this.tokens;
  }
}

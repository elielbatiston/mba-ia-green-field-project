import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import { DataSource, EntityManager, IsNull, LessThan } from 'typeorm';
import authConfig from './auth.config';
import { ACTION_TOKEN_BYTES } from './auth.constants';
import {
  UserActionToken,
  UserActionTokenType,
} from './entities/user-action-token.entity';

/** Single-use opaque tokens sent by email. */
@Injectable()
export class ActionTokensService {
  private readonly ttlSeconds: Record<UserActionTokenType, number>;

  constructor(
    private readonly dataSource: DataSource,
    @Inject(authConfig.KEY)
    config: ConfigType<typeof authConfig>,
  ) {
    this.ttlSeconds = {
      [UserActionTokenType.EMAIL_CONFIRMATION]: config.confirmationTokenTtl,
      [UserActionTokenType.PASSWORD_RESET]: config.resetTokenTtl,
    };
  }

  /**
   * Replaces the user's unused tokens of this type and returns the raw one.
   * `manager` must belong to a transaction: the lock that stops concurrent calls
   * from leaving two usable tokens lasts until it ends.
   */
  async issue(
    manager: EntityManager,
    userId: string,
    type: UserActionTokenType,
  ): Promise<string> {
    // Advisory: locking the user row here could deadlock with a password reset.
    await manager.query(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
      [`action-token:${userId}:${type}`],
    );
    await manager.delete(UserActionToken, { userId, type, usedAt: IsNull() });

    const rawToken = randomBytes(ACTION_TOKEN_BYTES).toString('hex');
    await manager.insert(UserActionToken, {
      userId,
      type,
      tokenHash: this.hashToken(rawToken),
      expiresAt: new Date(Date.now() + this.ttlSeconds[type] * 1000),
    });
    return rawToken;
  }

  /**
   * Marks the token as used in one statement, so concurrent calls cannot both
   * succeed. Returns the owner's id, or null if the token is not usable.
   */
  async consume(
    manager: EntityManager,
    rawToken: string,
    type: UserActionTokenType,
  ): Promise<string | null> {
    const result = await manager
      .createQueryBuilder()
      .update(UserActionToken)
      .set({ usedAt: () => 'now()' })
      .where({
        tokenHash: this.hashToken(rawToken),
        type,
        usedAt: IsNull(),
      })
      .andWhere('expiresAt > now()')
      .returning('user_id')
      .execute();

    const [row] = result.raw as { user_id: string }[];
    return row?.user_id ?? null;
  }

  async deleteExpiredBefore(cutoff: Date): Promise<number> {
    const { affected } = await this.dataSource.manager.delete(UserActionToken, {
      expiresAt: LessThan(cutoff),
    });
    return affected ?? 0;
  }

  private hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }
}

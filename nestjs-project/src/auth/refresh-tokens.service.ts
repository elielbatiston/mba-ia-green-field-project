import { randomUUID } from 'crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull, LessThan } from 'typeorm';
import { TOKEN_TYPE } from './auth.constants';
import {
  InvalidRefreshTokenException,
  TokenReuseDetectedException,
} from './auth.errors';
import { RefreshToken } from './entities/refresh-token.entity';
import jwtConfig from './jwt/jwt.config';

export interface IssuedRefreshToken {
  id: string;
  token: string;
  expiresAt: Date;
}

export interface RotatedRefreshToken {
  userId: string;
  token: string;
  expiresAt: Date;
}

interface RefreshTokenPayload {
  sub: string;
  fam: string;
  jti: string;
  typ: typeof TOKEN_TYPE.REFRESH;
}

@Injectable()
export class RefreshTokensService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly jwt: JwtService,
    @Inject(jwtConfig.KEY)
    private readonly config: ConfigType<typeof jwtConfig>,
  ) {}

  async issue(
    manager: EntityManager | undefined,
    userId: string,
    familyId: string = randomUUID(),
  ): Promise<IssuedRefreshToken> {
    const id = randomUUID();
    const token = await this.jwt.signAsync(
      { sub: userId, fam: familyId, jti: id, typ: TOKEN_TYPE.REFRESH },
      {
        secret: this.config.refreshSecret,
        expiresIn: this.config.refreshTtl,
      },
    );
    // The row expires exactly when the JWT does.
    const { exp } = this.jwt.decode<{ exp: number }>(token);
    const expiresAt = new Date(exp * 1000);

    await (manager ?? this.dataSource.manager).insert(RefreshToken, {
      id,
      userId,
      familyId,
      expiresAt,
    });
    return { id, token, expiresAt };
  }

  /**
   * Exchanges a refresh token for a new one of the same family. Presenting an
   * already replaced token revokes the whole family (TD-13).
   */
  async rotate(rawToken: string): Promise<RotatedRefreshToken> {
    const payload = await this.verify(rawToken);

    // Failures are returned, not thrown, so that the reuse revocation commits.
    const outcome = await this.dataSource.transaction(async (manager) => {
      await this.lockUser(manager, payload.sub);
      const current = await manager.findOne(RefreshToken, {
        where: { id: payload.jti },
        lock: { mode: 'pessimistic_write' },
      });

      if (current?.replacedById) {
        await manager.update(
          RefreshToken,
          { familyId: current.familyId, revokedAt: IsNull() },
          { revokedAt: new Date() },
        );
        return new TokenReuseDetectedException();
      }
      if (!current || current.revokedAt || current.expiresAt <= new Date()) {
        return new InvalidRefreshTokenException();
      }

      const next = await this.issue(manager, current.userId, current.familyId);
      await manager.update(
        RefreshToken,
        { id: current.id },
        { revokedAt: new Date(), replacedById: next.id },
      );
      return {
        userId: current.userId,
        token: next.token,
        expiresAt: next.expiresAt,
      };
    });

    if (outcome instanceof Error) {
      throw outcome;
    }
    return outcome;
  }

  async revokeAllForUser(
    manager: EntityManager | undefined,
    userId: string,
  ): Promise<void> {
    const revoke = async (transaction: EntityManager) => {
      await this.lockUser(transaction, userId);
      await transaction.update(
        RefreshToken,
        { userId, revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
    };
    await (manager ? revoke(manager) : this.dataSource.transaction(revoke));
  }

  async deleteExpiredBefore(cutoff: Date): Promise<number> {
    const result = await this.dataSource.getRepository(RefreshToken).delete({
      expiresAt: LessThan(cutoff),
    });
    return result.affected ?? 0;
  }

  /**
   * Serializes rotation and revocation of one user's tokens until commit.
   * Without it, a revocation running next to a rotation would not see the row
   * the rotation inserts, and that session would survive.
   */
  private async lockUser(
    manager: EntityManager,
    userId: string,
  ): Promise<void> {
    await manager.query(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
      [userId],
    );
  }

  private async verify(rawToken: string): Promise<RefreshTokenPayload> {
    let payload: RefreshTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<RefreshTokenPayload>(rawToken, {
        secret: this.config.refreshSecret,
      });
    } catch {
      throw new InvalidRefreshTokenException();
    }
    if (payload.typ !== TOKEN_TYPE.REFRESH) {
      throw new InvalidRefreshTokenException();
    }
    return payload;
  }
}

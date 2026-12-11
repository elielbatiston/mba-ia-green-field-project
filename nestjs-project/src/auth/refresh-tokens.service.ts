import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DataSource, EntityManager, IsNull, LessThan, Raw } from 'typeorm';
import { UsersService } from '../users/users.service';
import authConfig from './auth.config';
import { RefreshToken } from './entities/refresh-token.entity';
import { InvalidRefreshTokenException } from './invalid-refresh-token.exception';
import jwtConfig from './jwt/jwt.config';
import { verifyTypedToken } from './jwt/verify-typed-token';
import { TokenReuseDetectedException } from './token-reuse-detected.exception';

export interface IssuedRefreshToken {
  token: string;
  expiresAt: Date;
}

export interface RotatedRefreshToken extends IssuedRefreshToken {
  userId: string;
}

export interface RefreshTokenPayload {
  sub: string;
  fam: string;
  jti: string;
  typ: 'refresh';
  iat: number;
  exp: number;
}

/**
 * Refresh JWTs backed by rows. Every rotation and revocation locks the user row
 * first, so they run one at a time per user.
 */
@Injectable()
export class RefreshTokensService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    @Inject(jwtConfig.KEY)
    private readonly jwt: ConfigType<typeof jwtConfig>,
    @Inject(authConfig.KEY)
    private readonly auth: ConfigType<typeof authConfig>,
  ) {}

  /**
   * To open a session, `manager` must belong to a transaction that holds the
   * user lock, or a concurrent revocation can miss the new token.
   */
  async issue(
    manager: EntityManager,
    userId: string,
    familyId: string = randomUUID(),
  ): Promise<IssuedRefreshToken> {
    const { token, expiresAt } = await this.create(manager, userId, familyId);
    return { token, expiresAt };
  }

  async rotate(rawToken: string): Promise<RotatedRefreshToken> {
    const { sub, jti } = await this.verify(rawToken);

    const rotated = await this.dataSource.transaction((manager) =>
      this.rotateLocked(manager, sub, jti),
    );
    // Thrown only here, so that the family revocation is committed.
    if (!rotated) {
      throw new TokenReuseDetectedException();
    }
    return rotated;
  }

  /** `manager` must belong to a transaction. */
  async revokeAllForUser(
    manager: EntityManager,
    userId: string,
  ): Promise<void> {
    await this.usersService.lockById(manager, userId);
    await this.revokeActive(manager, { userId });
  }

  /** Revoked rows stay until then too: reuse detection reads them. */
  async deleteExpiredBefore(cutoff: Date): Promise<number> {
    const { affected } = await this.dataSource.manager.delete(RefreshToken, {
      expiresAt: LessThan(cutoff),
    });
    return affected ?? 0;
  }

  /** Returns null after revoking the family of a reused token. */
  private async rotateLocked(
    manager: EntityManager,
    userId: string,
    tokenId: string,
  ): Promise<RotatedRefreshToken | null> {
    const user = await this.usersService.lockById(manager, userId);
    const current = await manager.findOne(RefreshToken, {
      where: { id: tokenId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!user || !current) {
      throw new InvalidRefreshTokenException();
    }

    if (current.replacedById) {
      return this.repeatRotation(manager, current, current.replacedById);
    }
    if (current.revokedAt) {
      throw new InvalidRefreshTokenException();
    }

    const next = await this.create(manager, userId, current.familyId);
    await manager.update(
      RefreshToken,
      { id: current.id },
      { revokedAt: () => 'now()', replacedById: next.id },
    );
    return { userId, token: next.token, expiresAt: next.expiresAt };
  }

  /** An already rotated token was presented again. */
  private async repeatRotation(
    manager: EntityManager,
    current: RefreshToken,
    successorId: string,
  ): Promise<RotatedRefreshToken | null> {
    const { userId, familyId } = current;
    const graceExpired = await manager.existsBy(RefreshToken, {
      id: current.id,
      revokedAt: Raw(
        (column) => `${column} < now() - make_interval(secs => :grace)`,
        { grace: this.auth.refreshGraceTtl },
      ),
    });
    if (graceExpired) {
      return this.revokeFamily(manager, familyId);
    }

    const familyActive = await manager.existsBy(RefreshToken, {
      familyId,
      revokedAt: IsNull(),
    });
    if (!familyActive) {
      throw new InvalidRefreshTokenException();
    }

    const successor = await manager.findOneByOrFail(RefreshToken, {
      id: successorId,
    });
    if (successor.revokedAt) {
      return this.revokeFamily(manager, familyId);
    }
    return {
      userId,
      token: await this.sign(successor),
      expiresAt: successor.expiresAt,
    };
  }

  private async revokeFamily(
    manager: EntityManager,
    familyId: string,
  ): Promise<null> {
    await this.revokeActive(manager, { familyId });
    return null;
  }

  private async revokeActive(
    manager: EntityManager,
    owner: { userId: string } | { familyId: string },
  ): Promise<void> {
    await manager.update(
      RefreshToken,
      { ...owner, revokedAt: IsNull() },
      { revokedAt: () => 'now()' },
    );
  }

  private async create(
    manager: EntityManager,
    userId: string,
    familyId: string,
  ): Promise<IssuedRefreshToken & { id: string }> {
    const id = randomUUID();
    // Whole seconds, so the row matches the JWT `exp` exactly.
    const issuedAt = Math.floor(Date.now() / 1000);
    const expiresAt = new Date((issuedAt + this.jwt.refreshTtl) * 1000);

    await manager.insert(RefreshToken, { id, userId, familyId, expiresAt });
    const token = await this.sign({ id, userId, familyId, expiresAt });
    return { id, token, expiresAt };
  }

  /** For an unchanged TTL, the same row always yields the same token. */
  private sign({
    id,
    userId,
    familyId,
    expiresAt,
  }: Pick<
    RefreshToken,
    'id' | 'userId' | 'familyId' | 'expiresAt'
  >): Promise<string> {
    const { refreshSecret, refreshTtl } = this.jwt;
    return this.jwtService.signAsync(
      {
        sub: userId,
        fam: familyId,
        jti: id,
        // Not `exp`: it would clash with the module's default `expiresIn`.
        iat: expiresAt.getTime() / 1000 - refreshTtl,
        typ: 'refresh',
      },
      { secret: refreshSecret, expiresIn: refreshTtl },
    );
  }

  private verify(token: string): Promise<RefreshTokenPayload> {
    return verifyTypedToken<RefreshTokenPayload>(
      this.jwtService,
      token,
      'refresh',
      () => new InvalidRefreshTokenException(),
      { secret: this.jwt.refreshSecret },
    );
  }
}

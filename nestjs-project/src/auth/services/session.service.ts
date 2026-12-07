import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import { type Clock, CLOCK } from '../../common/clock/clock';
import { generateOpaqueToken, hashToken } from '../../common/security/tokens';
import { normalizeEmail } from '../../users/normalize-email';
import {
  USERS_REPOSITORY,
  type UsersRepository,
} from '../../users/users.repository';
import {
  EmailNotConfirmedError,
  InvalidCredentialsError,
  InvalidRefreshTokenError,
} from '../auth.errors';
import { AUTH_OPTIONS, type AuthOptions } from '../auth.options';
import { RefreshToken } from '../entities/refresh-token.entity';
import {
  REFRESH_TOKENS_REPOSITORY,
  type RefreshTokensRepository,
} from '../repositories/refresh-tokens.repository';
import { type SessionTokens } from '../auth.types';
import { PasswordHasher } from './password-hasher.service';

export interface LoginInput {
  email: string;
  password: string;
}

/** Login, rotação de refresh token e logout. */
@Injectable()
export class SessionService {
  constructor(
    @Inject(USERS_REPOSITORY) private readonly users: UsersRepository,
    @Inject(REFRESH_TOKENS_REPOSITORY)
    private readonly refreshTokens: RefreshTokensRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly jwt: JwtService,
    @Inject(AUTH_OPTIONS) private readonly options: AuthOptions,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async login(input: LoginInput): Promise<SessionTokens> {
    const user = await this.users.findByEmail(normalizeEmail(input.email));

    // Verifica sempre um hash, mesmo sem usuário, para equalizar o tempo de resposta.
    const hash =
      user?.passwordHash ?? (await this.passwordHasher.placeholderHash());
    const passwordMatches = await this.passwordHasher.verify(
      hash,
      input.password,
    );

    if (!user || !passwordMatches) {
      throw new InvalidCredentialsError();
    }
    if (!user.isEmailConfirmed) {
      throw new EmailNotConfirmedError();
    }

    return this.startSession(user.id, randomUUID());
  }

  /**
   * Rotaciona o refresh token: revoga o atual e emite um novo da mesma família.
   * Reapresentar um token já revogado indica roubo: a família inteira é revogada.
   */
  async refresh(rawRefreshToken: string | undefined): Promise<SessionTokens> {
    if (!rawRefreshToken) {
      throw new InvalidRefreshTokenError();
    }

    const now = this.clock.now();
    const current = await this.refreshTokens.findByHash(
      hashToken(rawRefreshToken),
    );
    if (!current) {
      throw new InvalidRefreshTokenError();
    }

    if (current.isRevoked()) {
      await this.refreshTokens.revokeFamily(current.familyId, now);
      throw new InvalidRefreshTokenError();
    }

    if (!current.isActiveAt(now)) {
      throw new InvalidRefreshTokenError();
    }

    const user = await this.users.findById(current.userId);
    if (!user || !user.isEmailConfirmed) {
      throw new InvalidRefreshTokenError();
    }

    const rotated = await this.refreshTokens.revokeIfActive(current.id, now);
    if (!rotated) {
      // Perdeu uma corrida com outra rotação do mesmo token: trata como reuso.
      await this.refreshTokens.revokeFamily(current.familyId, now);
      throw new InvalidRefreshTokenError();
    }

    return this.startSession(current.userId, current.familyId);
  }

  /** Revoga o refresh token informado. Idempotente: token ausente ou inválido não é erro. */
  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) {
      return;
    }

    const token = await this.refreshTokens.findByHash(
      hashToken(rawRefreshToken),
    );
    if (token) {
      await this.refreshTokens.revokeIfActive(token.id, this.clock.now());
    }
  }

  private async startSession(
    userId: string,
    familyId: string,
  ): Promise<SessionTokens> {
    const now = this.clock.now();
    const refreshToken = generateOpaqueToken();

    await this.refreshTokens.insert(
      RefreshToken.create({
        userId,
        familyId,
        tokenHash: hashToken(refreshToken),
        ttlMs: this.options.refreshTokenTtlMs,
        now,
      }),
    );

    const accessToken = await this.jwt.signAsync(
      { sub: userId },
      { expiresIn: this.options.accessTokenTtlSeconds },
    );

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: this.options.accessTokenTtlSeconds,
      refreshToken,
    };
  }
}

import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { UsersService } from '../users/users.service';
import {
  EmailNotConfirmedException,
  InvalidCredentialsException,
  InvalidRefreshTokenException,
} from './auth.errors';
import { AccessTokenService } from './jwt/access-token.service';
import jwtConfig from './jwt/jwt.config';
import { PasswordHasherService } from './password-hasher.service';
import { RefreshTokensService } from './refresh-tokens.service';

export interface TokenResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export interface Session {
  tokens: TokenResponse;
  /** Goes to the client in an HttpOnly cookie, never in a body. */
  refreshToken: string;
}

@Injectable()
export class SessionService {
  constructor(
    private readonly users: UsersService,
    private readonly hasher: PasswordHasherService,
    private readonly accessTokens: AccessTokenService,
    private readonly refreshTokens: RefreshTokensService,
    @Inject(jwtConfig.KEY)
    private readonly config: ConfigType<typeof jwtConfig>,
  ) {}

  async login(email: string, password: string): Promise<Session> {
    const user = await this.users.findByEmailWithPassword(email);
    if (!user) {
      await this.hasher.verifyDummy(password);
      throw new InvalidCredentialsException();
    }
    if (!(await this.hasher.verify(user.passwordHash, password))) {
      throw new InvalidCredentialsException();
    }
    // Checked after the password, so it reveals nothing without it (TD-16).
    if (!user.emailConfirmedAt) {
      throw new EmailNotConfirmedException();
    }
    const { token } = await this.refreshTokens.issue(undefined, user.id);
    return this.openSession(user.id, token);
  }

  async refresh(rawToken: string | undefined): Promise<Session> {
    if (!rawToken) {
      throw new InvalidRefreshTokenException();
    }
    const { userId, token } = await this.refreshTokens.rotate(rawToken);
    return this.openSession(userId, token);
  }

  /** Ends every session of the user (TD-14). */
  async logout(userId: string): Promise<void> {
    await this.refreshTokens.revokeAllForUser(undefined, userId);
  }

  private async openSession(
    userId: string,
    refreshToken: string,
  ): Promise<Session> {
    return {
      tokens: {
        accessToken: await this.accessTokens.sign(userId),
        tokenType: 'Bearer',
        expiresIn: this.config.accessTtl,
      },
      refreshToken,
    };
  }
}

import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { UsersService } from '../users/users.service';
import type { TokenResponseDto } from './dto/token-response.dto';
import { EmailNotConfirmedException } from './email-not-confirmed.exception';
import { InvalidCredentialsException } from './invalid-credentials.exception';
import { InvalidRefreshTokenException } from './invalid-refresh-token.exception';
import { AccessTokenService } from './jwt/access-token.service';
import jwtConfig from './jwt/jwt.config';
import { PasswordHasherService } from './password-hasher.service';
import { RefreshTokensService } from './refresh-tokens.service';

export interface Session {
  tokens: TokenResponseDto;
  /** Goes in the cookie, never in a response body. */
  refreshToken: string;
}

@Injectable()
export class SessionService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly usersService: UsersService,
    private readonly passwordHasher: PasswordHasherService,
    private readonly accessTokenService: AccessTokenService,
    private readonly refreshTokensService: RefreshTokensService,
    @Inject(jwtConfig.KEY)
    private readonly jwt: ConfigType<typeof jwtConfig>,
  ) {}

  async login(email: string, password: string): Promise<Session> {
    const user = await this.usersService.findByEmailWithPassword(email);
    if (!user) {
      await this.passwordHasher.verifyDummy(password);
      throw new InvalidCredentialsException();
    }
    if (!(await this.passwordHasher.verify(user.passwordHash, password))) {
      throw new InvalidCredentialsException();
    }
    // Checked after the password, so only its owner learns the account state.
    if (!user.emailConfirmedAt) {
      throw new EmailNotConfirmedException();
    }
    const { token } = await this.refreshTokensService.issue(
      this.dataSource.manager,
      user.id,
    );
    return this.open(user.id, token);
  }

  async refresh(rawToken: string | undefined): Promise<Session> {
    if (!rawToken) {
      throw new InvalidRefreshTokenException();
    }
    const { userId, token } = await this.refreshTokensService.rotate(rawToken);
    return this.open(userId, token);
  }

  /** Ends every session of the user. */
  async logout(userId: string): Promise<void> {
    await this.dataSource.transaction((manager) =>
      this.refreshTokensService.revokeAllForUser(manager, userId),
    );
  }

  private async open(userId: string, refreshToken: string): Promise<Session> {
    return {
      tokens: {
        accessToken: await this.accessTokenService.sign(userId),
        tokenType: 'Bearer',
        expiresIn: this.jwt.accessTtl,
      },
      refreshToken,
    };
  }
}

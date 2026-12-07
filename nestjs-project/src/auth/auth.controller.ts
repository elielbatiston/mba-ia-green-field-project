import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { AUTH_OPTIONS, type AuthOptions } from './auth.options';
import {
  REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_PATH,
  RATE_LIMITS,
} from './auth.constants';
import { Cookie } from './decorators/cookie.decorator';
import { CurrentUser } from './decorators/current-user.decorator';
import {
  EmailDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  TokenDto,
} from './dto/auth.dto';
import { AccountRecoveryService } from './services/account-recovery.service';
import { ProfileService } from './services/profile.service';
import { RegistrationService } from './services/registration.service';
import { SessionService } from './services/session.service';
import {
  type AccessTokenResponse,
  type AuthenticatedUser,
  type ProfileResponse,
  type SessionTokens,
} from './auth.types';

interface MessageResponse {
  message: string;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly registration: RegistrationService,
    private readonly recovery: AccountRecoveryService,
    private readonly session: SessionService,
    private readonly profile: ProfileService,
    @Inject(AUTH_OPTIONS) private readonly options: AuthOptions,
  ) {}

  @Public()
  @Throttle({ default: RATE_LIMITS.register })
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() dto: RegisterDto): Promise<MessageResponse> {
    await this.registration.register(dto);
    return {
      message:
        'Cadastro realizado. Enviamos um link de confirmação para o seu e-mail.',
    };
  }

  @Public()
  @Throttle({ default: RATE_LIMITS.confirmEmail })
  @Post('confirm-email')
  @HttpCode(HttpStatus.OK)
  async confirmEmail(@Body() dto: TokenDto): Promise<MessageResponse> {
    await this.recovery.confirmEmail(dto.token);
    return { message: 'E-mail confirmado com sucesso.' };
  }

  @Public()
  @Throttle({ default: RATE_LIMITS.resendConfirmation })
  @Post('resend-confirmation')
  @HttpCode(HttpStatus.ACCEPTED)
  async resendConfirmation(@Body() dto: EmailDto): Promise<MessageResponse> {
    await this.recovery.resendEmailConfirmation(dto.email);
    return { message: ACCEPTED_MESSAGE };
  }

  @Public()
  @Throttle({ default: RATE_LIMITS.login })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AccessTokenResponse> {
    const tokens = await this.session.login(dto);
    return this.respondWithSession(tokens, response);
  }

  @Public()
  @Throttle({ default: RATE_LIMITS.refresh })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Cookie(REFRESH_COOKIE_NAME) refreshToken: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AccessTokenResponse> {
    const tokens = await this.session.refresh(refreshToken);
    return this.respondWithSession(tokens, response);
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Cookie(REFRESH_COOKIE_NAME) refreshToken: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.session.logout(refreshToken);
    response.clearCookie(REFRESH_COOKIE_NAME, this.baseCookieOptions());
  }

  @Public()
  @Throttle({ default: RATE_LIMITS.forgotPassword })
  @Post('forgot-password')
  @HttpCode(HttpStatus.ACCEPTED)
  async forgotPassword(@Body() dto: EmailDto): Promise<MessageResponse> {
    await this.recovery.requestPasswordReset(dto.email);
    return { message: ACCEPTED_MESSAGE };
  }

  @Public()
  @Throttle({ default: RATE_LIMITS.resetPassword })
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<MessageResponse> {
    await this.recovery.resetPassword(dto.token, dto.password);
    return {
      message: 'Senha redefinida com sucesso. Faça login com a nova senha.',
    };
  }

  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser): Promise<ProfileResponse> {
    return this.profile.getProfile(user.id);
  }

  /** Devolve o access token no corpo e o refresh token somente em cookie httpOnly. */
  private respondWithSession(
    tokens: SessionTokens,
    response: Response,
  ): AccessTokenResponse {
    response.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, {
      ...this.baseCookieOptions(),
      maxAge: this.options.refreshTokenTtlMs,
    });

    return {
      accessToken: tokens.accessToken,
      tokenType: tokens.tokenType,
      expiresIn: tokens.expiresIn,
    };
  }

  private baseCookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.options.cookieSecure,
      sameSite: 'strict',
      path: REFRESH_COOKIE_PATH,
    };
  }
}

const ACCEPTED_MESSAGE =
  'Se o e-mail estiver cadastrado, enviaremos as instruções em instantes.';

import {
  Body,
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import appConfig from '../config/app.config';
import type { UserResponse } from '../users/user.response';
import { AuthThrottlerGuard } from './auth-throttler.guard';
import { REFRESH_COOKIE } from './auth.constants';
import { ConfirmEmailDto } from './dto/confirm-email.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResendConfirmationDto } from './dto/resend-confirmation.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { EmailConfirmationService } from './email-confirmation.service';
import { CurrentUser } from './jwt/current-user.decorator';
import { JwtAuthGuard } from './jwt/jwt-auth.guard';
import type { AuthenticatedUser } from './jwt/jwt-auth.guard';
import jwtConfig from './jwt/jwt.config';
import { PasswordResetService } from './password-reset.service';
import { clearRefreshCookie, setRefreshCookie } from './refresh-cookie';
import { RegistrationService } from './registration.service';
import { SessionService } from './session.service';
import type { Session, TokenResponse } from './session.service';

// Every route has the default tier; the strict one is opted into per route.
@Controller('auth')
@UseGuards(AuthThrottlerGuard)
@SkipThrottle({ strict: true })
export class AuthController {
  constructor(
    private readonly registration: RegistrationService,
    private readonly emailConfirmation: EmailConfirmationService,
    private readonly sessions: SessionService,
    private readonly passwordReset: PasswordResetService,
    @Inject(appConfig.KEY)
    private readonly app: ConfigType<typeof appConfig>,
    @Inject(jwtConfig.KEY)
    private readonly jwt: ConfigType<typeof jwtConfig>,
  ) {}

  @Post('register')
  @Header('Cache-Control', 'no-store')
  register(@Body() dto: RegisterDto): Promise<UserResponse> {
    return this.registration.register(dto);
  }

  @Post('confirm-email')
  @HttpCode(HttpStatus.NO_CONTENT)
  confirmEmail(@Body() dto: ConfirmEmailDto): Promise<void> {
    return this.emailConfirmation.confirm(dto.token);
  }

  @Post('resend-confirmation')
  @SkipThrottle({ strict: false })
  @HttpCode(HttpStatus.NO_CONTENT)
  resendConfirmation(@Body() dto: ResendConfirmationDto): Promise<void> {
    return this.emailConfirmation.resend(dto.email);
  }

  @Post('login')
  @SkipThrottle({ strict: false })
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TokenResponse> {
    const session = await this.sessions.login(dto.email, dto.password);
    return this.respondWith(session, response);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TokenResponse> {
    const cookies = request.cookies as Record<string, unknown>;
    const cookie = cookies[REFRESH_COOKIE.NAME];
    const session = await this.sessions.refresh(
      typeof cookie === 'string' ? cookie : undefined,
    );
    return this.respondWith(session, response);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.sessions.logout(user.id);
    clearRefreshCookie(response, this.app.nodeEnv);
  }

  @Post('forgot-password')
  @SkipThrottle({ strict: false })
  @HttpCode(HttpStatus.NO_CONTENT)
  forgotPassword(@Body() dto: ForgotPasswordDto): Promise<void> {
    return this.passwordReset.requestReset(dto.email);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    return this.passwordReset.reset(dto.token, dto.password);
  }

  private respondWith(session: Session, response: Response): TokenResponse {
    setRefreshCookie(response, session.refreshToken, {
      nodeEnv: this.app.nodeEnv,
      ttlSeconds: this.jwt.refreshTtl,
    });
    return session.tokens;
  }
}

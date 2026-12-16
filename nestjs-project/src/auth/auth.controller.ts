import {
  Body,
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { ChannelHandleUnavailableException } from '../channels/channel-handle-unavailable.exception';
import { ERROR_CODES } from '../common/errors/error-codes.constants';
import { ApiErrorResponse } from '../common/openapi/api-error-response.decorator';
import { UserResponseDto } from '../users/dto/user-response.dto';
import { EmailAlreadyExistsException } from './email-already-exists.exception';
import { EmailNotConfirmedException } from './email-not-confirmed.exception';
import { InvalidCredentialsException } from './invalid-credentials.exception';
import { InvalidOrExpiredTokenException } from './invalid-or-expired-token.exception';
import { InvalidRefreshTokenException } from './invalid-refresh-token.exception';
import { InvalidAccessTokenException } from './jwt/invalid-access-token.exception';
import { TokenReuseDetectedException } from './token-reuse-detected.exception';
import { REFRESH_COOKIE_SECURITY } from './auth.constants';
import { AuthThrottlerGuard } from './auth-throttler.guard';
import { ConfirmEmailDto } from './dto/confirm-email.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResendConfirmationDto } from './dto/resend-confirmation.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { TokenResponseDto } from './dto/token-response.dto';
import { EmailConfirmationService } from './email-confirmation.service';
import type { AuthenticatedUser } from './jwt/authenticated-user';
import { CurrentUser } from './jwt/current-user.decorator';
import { JwtAuthGuard } from './jwt/jwt-auth.guard';
import { PasswordResetService } from './password-reset.service';
import {
  CLEARS_REFRESH_COOKIE,
  RefreshCookie,
  SETS_REFRESH_COOKIE,
} from './refresh-cookie';
import { RegistrationService } from './registration.service';
import { SessionService } from './session.service';
import type { Session } from './session.service';

@ApiTags('auth')
@Controller('auth')
@UseGuards(AuthThrottlerGuard)
// `strict` is opted into by the handlers that check credentials or send email.
@SkipThrottle({ strict: true })
@ApiErrorResponse(429, [ERROR_CODES.TOO_MANY_REQUESTS], {
  headers: {
    'Retry-After': {
      description: 'Seconds to wait before retrying',
      schema: { type: 'integer' },
    },
  },
})
export class AuthController {
  constructor(
    private readonly registrationService: RegistrationService,
    private readonly emailConfirmationService: EmailConfirmationService,
    private readonly sessionService: SessionService,
    private readonly refreshCookie: RefreshCookie,
    private readonly passwordResetService: PasswordResetService,
  ) {}

  @Post('register')
  // The body carries the user's email.
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Register a new user',
    description:
      'Creates the account and its channel, then emails a link to confirm the address.',
  })
  @ApiResponse({
    status: 201,
    description: 'Account created',
    type: UserResponseDto,
  })
  @ApiErrorResponse(400, [ERROR_CODES.VALIDATION_ERROR])
  @ApiErrorResponse(409, [
    EmailAlreadyExistsException,
    ChannelHandleUnavailableException,
  ])
  register(@Body() dto: RegisterDto): Promise<UserResponseDto> {
    return this.registrationService.register(dto);
  }

  @Post('confirm-email')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Confirm an email address',
    description:
      'Confirms the account with the single-use token received by email.',
  })
  @ApiResponse({ status: 204, description: 'Email confirmed' })
  @ApiErrorResponse(400, [
    ERROR_CODES.VALIDATION_ERROR,
    InvalidOrExpiredTokenException,
  ])
  confirmEmail(@Body() dto: ConfirmEmailDto): Promise<void> {
    return this.emailConfirmationService.confirm(dto.token);
  }

  @Post('resend-confirmation')
  @SkipThrottle({ strict: false })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Resend the confirmation email',
    description:
      'Sends a new link, invalidating earlier ones, if the account exists and is unconfirmed. The response is the same in every case.',
  })
  @ApiResponse({ status: 204, description: 'Request accepted' })
  @ApiErrorResponse(400, [ERROR_CODES.VALIDATION_ERROR])
  resendConfirmation(@Body() dto: ResendConfirmationDto): Promise<void> {
    return this.emailConfirmationService.resend(dto.email);
  }

  @Post('login')
  @SkipThrottle({ strict: false })
  @HttpCode(HttpStatus.OK)
  // The body carries a token.
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Log in',
    description:
      'Opens a session: returns an access token and sets the `refresh_token` cookie.',
  })
  @ApiResponse({
    status: 200,
    description: 'Session opened',
    headers: SETS_REFRESH_COOKIE,
    type: TokenResponseDto,
  })
  @ApiErrorResponse(400, [ERROR_CODES.VALIDATION_ERROR])
  @ApiErrorResponse(401, [InvalidCredentialsException])
  @ApiErrorResponse(403, [EmailNotConfirmedException])
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<TokenResponseDto> {
    const session = await this.sessionService.login(dto.email, dto.password);
    return this.deliver(res, session);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiCookieAuth(REFRESH_COOKIE_SECURITY)
  @ApiOperation({
    summary: 'Refresh a session',
    description:
      'Exchanges the `refresh_token` cookie for a new access token and a rotated cookie.',
  })
  @ApiResponse({
    status: 200,
    description: 'Session refreshed',
    headers: SETS_REFRESH_COOKIE,
    type: TokenResponseDto,
  })
  @ApiErrorResponse(401, [
    InvalidRefreshTokenException,
    TokenReuseDetectedException,
  ])
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<TokenResponseDto> {
    const session = await this.sessionService.refresh(
      this.refreshCookie.read(req),
    );
    return this.deliver(res, session);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth(REFRESH_COOKIE_SECURITY)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Log out',
    description:
      'Ends every session of the user and clears the `refresh_token` cookie.',
  })
  @ApiResponse({
    status: 204,
    description: 'Logged out',
    headers: CLEARS_REFRESH_COOKIE,
  })
  @ApiErrorResponse(401, [InvalidAccessTokenException])
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.sessionService.logout(user.id);
    this.refreshCookie.clear(res);
  }

  @Post('forgot-password')
  @SkipThrottle({ strict: false })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Request a password reset',
    description:
      'Emails a reset link, invalidating earlier ones, if the account exists. The response is the same in every case.',
  })
  @ApiResponse({ status: 204, description: 'Request accepted' })
  @ApiErrorResponse(400, [ERROR_CODES.VALIDATION_ERROR])
  forgotPassword(@Body() dto: ForgotPasswordDto): Promise<void> {
    return this.passwordResetService.requestReset(dto.email);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Set a new password',
    description:
      'Uses the single-use token received by email. Ends every session and confirms the email address.',
  })
  @ApiResponse({ status: 204, description: 'Password changed' })
  @ApiErrorResponse(400, [
    ERROR_CODES.VALIDATION_ERROR,
    InvalidOrExpiredTokenException,
  ])
  resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    return this.passwordResetService.reset(dto.token, dto.password);
  }

  /** The refresh token travels only in the cookie, never in the body. */
  private deliver(res: Response, session: Session): TokenResponseDto {
    this.refreshCookie.set(res, session.refreshToken);
    return session.tokens;
  }
}

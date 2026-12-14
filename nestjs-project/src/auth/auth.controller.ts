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
  ApiOperation,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { ApiErrorEnvelope } from '../common/openapi/api-error-envelope.dto';
import { UserResponseDto } from '../users/dto/user-response.dto';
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
import { RefreshCookie } from './refresh-cookie';
import { RegistrationService } from './registration.service';
import { SessionService } from './session.service';
import type { Session } from './session.service';

@ApiTags('auth')
@Controller('auth')
@UseGuards(AuthThrottlerGuard)
// `strict` is opted into by the handlers that check credentials or send email.
@SkipThrottle({ strict: true })
@ApiResponse({
  status: 429,
  description: 'TOO_MANY_REQUESTS, with a `Retry-After` header',
  schema: { $ref: getSchemaPath(ApiErrorEnvelope) },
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
  @ApiResponse({
    status: 400,
    description: 'VALIDATION_ERROR',
    schema: { $ref: getSchemaPath(ApiErrorEnvelope) },
  })
  @ApiResponse({
    status: 409,
    description: 'EMAIL_ALREADY_EXISTS or CHANNEL_HANDLE_UNAVAILABLE',
    schema: { $ref: getSchemaPath(ApiErrorEnvelope) },
  })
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
  @ApiResponse({
    status: 400,
    description: 'VALIDATION_ERROR or INVALID_OR_EXPIRED_TOKEN',
    schema: { $ref: getSchemaPath(ApiErrorEnvelope) },
  })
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
  @ApiResponse({
    status: 400,
    description: 'VALIDATION_ERROR',
    schema: { $ref: getSchemaPath(ApiErrorEnvelope) },
  })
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
    type: TokenResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'VALIDATION_ERROR',
    schema: { $ref: getSchemaPath(ApiErrorEnvelope) },
  })
  @ApiResponse({
    status: 401,
    description: 'INVALID_CREDENTIALS',
    schema: { $ref: getSchemaPath(ApiErrorEnvelope) },
  })
  @ApiResponse({
    status: 403,
    description: 'EMAIL_NOT_CONFIRMED',
    schema: { $ref: getSchemaPath(ApiErrorEnvelope) },
  })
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
  @ApiOperation({
    summary: 'Refresh a session',
    description:
      'Exchanges the `refresh_token` cookie for a new access token and a rotated cookie.',
  })
  @ApiResponse({
    status: 200,
    description: 'Session refreshed',
    type: TokenResponseDto,
  })
  @ApiResponse({
    status: 401,
    description: 'INVALID_REFRESH_TOKEN or TOKEN_REUSE_DETECTED',
    schema: { $ref: getSchemaPath(ApiErrorEnvelope) },
  })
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
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Log out',
    description:
      'Ends every session of the user and clears the `refresh_token` cookie.',
  })
  @ApiResponse({ status: 204, description: 'Logged out' })
  @ApiResponse({
    status: 401,
    description: 'INVALID_ACCESS_TOKEN',
    schema: { $ref: getSchemaPath(ApiErrorEnvelope) },
  })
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
  @ApiResponse({
    status: 400,
    description: 'VALIDATION_ERROR',
    schema: { $ref: getSchemaPath(ApiErrorEnvelope) },
  })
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
  @ApiResponse({
    status: 400,
    description: 'VALIDATION_ERROR or INVALID_OR_EXPIRED_TOKEN',
    schema: { $ref: getSchemaPath(ApiErrorEnvelope) },
  })
  resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    return this.passwordResetService.reset(dto.token, dto.password);
  }

  /** The refresh token travels only in the cookie, never in the body. */
  private deliver(res: Response, session: Session): TokenResponseDto {
    this.refreshCookie.set(res, session.refreshToken);
    return session.tokens;
  }
}

import {
  Body,
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { ApiErrorEnvelope } from '../common/openapi/api-error-envelope.dto';
import { UserResponseDto } from '../users/dto/user-response.dto';
import { ConfirmEmailDto } from './dto/confirm-email.dto';
import { RegisterDto } from './dto/register.dto';
import { ResendConfirmationDto } from './dto/resend-confirmation.dto';
import { EmailConfirmationService } from './email-confirmation.service';
import { RegistrationService } from './registration.service';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly registrationService: RegistrationService,
    private readonly emailConfirmationService: EmailConfirmationService,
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
}

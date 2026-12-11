import { Body, Controller, Header, Post } from '@nestjs/common';
import {
  ApiOperation,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { ApiErrorEnvelope } from '../common/openapi/api-error-envelope.dto';
import { UserResponseDto } from '../users/dto/user-response.dto';
import { RegisterDto } from './dto/register.dto';
import { RegistrationService } from './registration.service';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly registrationService: RegistrationService) {}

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
}

import { Module } from '@nestjs/common';
import { ConfigModule, ConfigType } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import { ChannelsModule } from '../channels/channels.module';
import { MailModule } from '../mail/mail.module';
import { UsersModule } from '../users/users.module';
import { ActionTokensService } from './action-tokens.service';
import authConfig from './auth.config';
import { AuthController } from './auth.controller';
import { EmailConfirmationService } from './email-confirmation.service';
import { RefreshToken } from './entities/refresh-token.entity';
import { UserActionToken } from './entities/user-action-token.entity';
import { JwtAuthModule } from './jwt/jwt-auth.module';
import jwtConfig from './jwt/jwt.config';
import { PasswordHasherService } from './password-hasher.service';
import { PasswordResetService } from './password-reset.service';
import { RefreshTokensService } from './refresh-tokens.service';
import { RegistrationService } from './registration.service';
import { SessionService } from './session.service';
import throttleConfig from './throttle.config';
import { TokenCleanupService } from './token-cleanup.service';

@Module({
  imports: [
    ConfigModule.forFeature(authConfig),
    ConfigModule.forFeature(jwtConfig),
    TypeOrmModule.forFeature([UserActionToken, RefreshToken]),
    UsersModule,
    ChannelsModule,
    MailModule,
    JwtAuthModule,
    // No APP_GUARD: the limits apply only where AuthThrottlerGuard is used.
    ThrottlerModule.forRootAsync({
      ...throttleConfig.asProvider(),
      useFactory: (config: ConfigType<typeof throttleConfig>) => [
        { name: 'default', ttl: config.ttlMs, limit: config.limit },
        { name: 'strict', ttl: config.ttlMs, limit: config.strictLimit },
      ],
    }),
  ],
  controllers: [AuthController],
  providers: [
    PasswordHasherService,
    ActionTokensService,
    RefreshTokensService,
    RegistrationService,
    EmailConfirmationService,
    SessionService,
    PasswordResetService,
    TokenCleanupService,
  ],
})
export class AuthModule {}

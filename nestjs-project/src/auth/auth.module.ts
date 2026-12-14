import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import type { ConfigType } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActionTokensService } from './action-tokens.service';
import { AuthController } from './auth.controller';
import authConfig from './auth.config';
import { EmailConfirmationService } from './email-confirmation.service';
import { UserActionToken } from './entities/user-action-token.entity';
import { RefreshToken } from './entities/refresh-token.entity';
import { AuthMailListener } from './events/auth-mail.listener';
import { JwtAuthModule } from './jwt/jwt-auth.module';
import jwtConfig from './jwt/jwt.config';
import { RefreshCookie } from './refresh-cookie';
import { PasswordHasherService } from './password-hasher.service';
import { PasswordResetService } from './password-reset.service';
import { RefreshTokensService } from './refresh-tokens.service';
import { RegistrationService } from './registration.service';
import { SessionService } from './session.service';
import throttleConfig from './throttle.config';
import { TokenCleanupService } from './token-cleanup.service';
import { ChannelsModule } from '../channels/channels.module';
import appConfig from '../config/app.config';
import { MailModule } from '../mail/mail.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    ConfigModule.forFeature(appConfig),
    ConfigModule.forFeature(authConfig),
    ConfigModule.forFeature(jwtConfig),
    TypeOrmModule.forFeature([UserActionToken, RefreshToken]),
    // Applied by `AuthThrottlerGuard` on the controller, so only /auth/* counts.
    ThrottlerModule.forRootAsync({
      ...throttleConfig.asProvider(),
      useFactory: ({
        ttlMs,
        limit,
        strictLimit,
      }: ConfigType<typeof throttleConfig>) => [
        { name: 'default', ttl: ttlMs, limit },
        { name: 'strict', ttl: ttlMs, limit: strictLimit },
      ],
    }),
    JwtAuthModule,
    MailModule,
    UsersModule,
    ChannelsModule,
  ],
  controllers: [AuthController],
  providers: [
    PasswordHasherService,
    ActionTokensService,
    RefreshTokensService,
    AuthMailListener,
    RegistrationService,
    EmailConfirmationService,
    SessionService,
    PasswordResetService,
    RefreshCookie,
    TokenCleanupService,
  ],
})
export class AuthModule {}

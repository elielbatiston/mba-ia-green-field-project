import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtModuleOptions } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { EnvironmentVariables } from '../config/env.validation';
import { ChannelsModule } from '../channels/channels.module';
import { MailModule } from '../mail/mail.module';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AUTH_OPTIONS, buildAuthOptions } from './auth.options';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { ACTION_TOKENS_REPOSITORY } from './repositories/action-tokens.repository';
import { REFRESH_TOKENS_REPOSITORY } from './repositories/refresh-tokens.repository';
import { TypeOrmActionTokensRepository } from './repositories/typeorm-action-tokens.repository';
import { TypeOrmRefreshTokensRepository } from './repositories/typeorm-refresh-tokens.repository';
import { AccountMailer } from './services/account-mailer.service';
import { AccountRecoveryService } from './services/account-recovery.service';
import { ActionTokenService } from './services/action-token.service';
import { PasswordHasher } from './services/password-hasher.service';
import { ProfileService } from './services/profile.service';
import { RegistrationService } from './services/registration.service';
import { SessionService } from './services/session.service';
import { JwtStrategy } from './strategies/jwt.strategy';

@Module({
  imports: [
    ChannelsModule,
    UsersModule,
    MailModule,
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (
        config: ConfigService<EnvironmentVariables, true>,
      ): JwtModuleOptions => ({
        secret: config.get('JWT_ACCESS_SECRET', { infer: true }),
        signOptions: { algorithm: 'HS256' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    {
      provide: AUTH_OPTIONS,
      inject: [ConfigService],
      useFactory: buildAuthOptions,
    },
    {
      provide: ACTION_TOKENS_REPOSITORY,
      useClass: TypeOrmActionTokensRepository,
    },
    {
      provide: REFRESH_TOKENS_REPOSITORY,
      useClass: TypeOrmRefreshTokensRepository,
    },
    PasswordHasher,
    ActionTokenService,
    AccountMailer,
    RegistrationService,
    SessionService,
    AccountRecoveryService,
    ProfileService,
    JwtStrategy,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AuthModule {}

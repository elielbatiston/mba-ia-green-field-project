import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActionTokensService } from './action-tokens.service';
import authConfig from './auth.config';
import { UserActionToken } from './entities/user-action-token.entity';
import { RefreshToken } from './entities/refresh-token.entity';
import { AuthMailListener } from './events/auth-mail.listener';
import { JwtAuthModule } from './jwt/jwt-auth.module';
import jwtConfig from './jwt/jwt.config';
import { PasswordHasherService } from './password-hasher.service';
import { RefreshTokensService } from './refresh-tokens.service';
import { MailModule } from '../mail/mail.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    ConfigModule.forFeature(authConfig),
    ConfigModule.forFeature(jwtConfig),
    TypeOrmModule.forFeature([UserActionToken, RefreshToken]),
    JwtAuthModule,
    MailModule,
    UsersModule,
  ],
  providers: [
    PasswordHasherService,
    ActionTokensService,
    RefreshTokensService,
    AuthMailListener,
  ],
})
export class AuthModule {}

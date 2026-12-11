import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActionTokensService } from './action-tokens.service';
import authConfig from './auth.config';
import { UserActionToken } from './entities/user-action-token.entity';
import { PasswordHasherService } from './password-hasher.service';

@Module({
  imports: [
    ConfigModule.forFeature(authConfig),
    TypeOrmModule.forFeature([UserActionToken]),
  ],
  providers: [PasswordHasherService, ActionTokensService],
})
export class AuthModule {}

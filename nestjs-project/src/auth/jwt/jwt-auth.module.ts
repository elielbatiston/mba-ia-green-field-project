import { Module } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AccessTokenService } from './access-token.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import jwtConfig from './jwt.config';

/**
 * Separate from AuthModule so that other modules (e.g. UsersModule) can use
 * the guard without a circular import.
 */
@Module({
  imports: [
    JwtModule.registerAsync({
      ...jwtConfig.asProvider(),
      useFactory: (config: ConfigType<typeof jwtConfig>) => ({
        secret: config.accessSecret,
        signOptions: { expiresIn: config.accessTtl },
      }),
    }),
  ],
  providers: [AccessTokenService, JwtAuthGuard],
  exports: [JwtModule, AccessTokenService, JwtAuthGuard],
})
export class JwtAuthModule {}

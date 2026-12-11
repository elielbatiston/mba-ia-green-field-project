import { createSecretKey } from 'node:crypto';
import { Module } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AccessTokenService } from './access-token.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import jwtConfig from './jwt.config';

/** Separate from AuthModule so other modules can use the guard without a cycle. */
@Module({
  imports: [
    JwtModule.registerAsync({
      ...jwtConfig.asProvider(),
      useFactory: (config: ConfigType<typeof jwtConfig>) => ({
        // A string makes jsonwebtoken try it as a PEM key on every call.
        secret: createSecretKey(config.accessSecret, 'utf8'),
        signOptions: { expiresIn: config.accessTtl },
      }),
    }),
  ],
  providers: [AccessTokenService, JwtAuthGuard],
  exports: [JwtModule, AccessTokenService, JwtAuthGuard],
})
export class JwtAuthModule {}

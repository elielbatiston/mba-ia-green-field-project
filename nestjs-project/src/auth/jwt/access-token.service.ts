import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InvalidAccessTokenException } from './invalid-access-token.exception';
import { verifyTypedToken } from './verify-typed-token';

export interface AccessTokenPayload {
  sub: string;
  jti: string;
  typ: 'access';
  iat: number;
  exp: number;
}

@Injectable()
export class AccessTokenService {
  constructor(private readonly jwtService: JwtService) {}

  sign(userId: string): Promise<string> {
    return this.jwtService.signAsync({
      sub: userId,
      jti: randomUUID(),
      typ: 'access',
    });
  }

  verify(token: string): Promise<AccessTokenPayload> {
    return verifyTypedToken<AccessTokenPayload>(
      this.jwtService,
      token,
      'access',
      () => InvalidAccessTokenException.rejectedToken(),
    );
  }
}

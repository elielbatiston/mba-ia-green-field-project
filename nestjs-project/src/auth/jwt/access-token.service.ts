import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JsonWebTokenError, JwtService } from '@nestjs/jwt';
import { InvalidAccessTokenException } from './invalid-access-token.exception';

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

  async verify(token: string): Promise<AccessTokenPayload> {
    let payload: AccessTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token);
    } catch (error) {
      // Base class of the expired and not-before errors too.
      if (error instanceof JsonWebTokenError) {
        throw InvalidAccessTokenException.rejectedToken();
      }
      throw error;
    }
    if (payload.typ !== 'access') {
      throw InvalidAccessTokenException.rejectedToken();
    }
    return payload;
  }
}

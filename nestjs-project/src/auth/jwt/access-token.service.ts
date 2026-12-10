import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TOKEN_TYPE } from '../auth.constants';

export interface AccessTokenPayload {
  sub: string;
  typ: typeof TOKEN_TYPE.ACCESS;
}

/** Secret and lifetime come from the JwtModule defaults (see JwtAuthModule). */
@Injectable()
export class AccessTokenService {
  constructor(private readonly jwt: JwtService) {}

  sign(userId: string): Promise<string> {
    return this.jwt.signAsync({ sub: userId, typ: TOKEN_TYPE.ACCESS });
  }

  /** Rejects expired, forged and non-access tokens. */
  async verify(token: string): Promise<AccessTokenPayload> {
    const payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    if (payload.typ !== TOKEN_TYPE.ACCESS) {
      throw new Error('Not an access token');
    }
    return payload;
  }
}

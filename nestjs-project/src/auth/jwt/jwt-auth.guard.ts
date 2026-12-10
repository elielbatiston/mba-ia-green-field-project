import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AccessTokenPayload, AccessTokenService } from './access-token.service';
import { InvalidAccessTokenException } from './jwt.errors';

export interface AuthenticatedUser {
  id: string;
}

export type AuthenticatedRequest = Request & { user?: AuthenticatedUser };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly accessTokens: AccessTokenService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.extractBearerToken(request);
    if (!token) {
      throw new InvalidAccessTokenException();
    }

    let payload: AccessTokenPayload;
    try {
      payload = await this.accessTokens.verify(token);
    } catch {
      throw new InvalidAccessTokenException({ tokenPresented: true });
    }
    request.user = { id: payload.sub };
    return true;
  }

  private extractBearerToken(request: Request): string | undefined {
    const match = /^Bearer +([^ ]+)$/i.exec(
      request.headers.authorization ?? '',
    );
    return match?.[1];
  }
}

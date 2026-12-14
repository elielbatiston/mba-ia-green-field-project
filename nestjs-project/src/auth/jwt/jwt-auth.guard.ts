import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { AccessTokenService } from './access-token.service';
import type { AuthenticatedRequest } from './authenticated-user';
import { InvalidAccessTokenException } from './invalid-access-token.exception';

/** The scheme is case-insensitive (RFC 9110 §11.1). */
const BEARER_HEADER = /^Bearer +(\S+)$/i;

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly accessTokenService: AccessTokenService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = BEARER_HEADER.exec(request.headers.authorization ?? '')?.[1];
    if (!token) {
      throw new InvalidAccessTokenException();
    }
    const { sub } = await this.accessTokenService.verify(token);
    request.user = { id: sub };
    return true;
  }
}

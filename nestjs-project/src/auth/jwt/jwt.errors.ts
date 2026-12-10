import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/errors/domain.exception';

export class InvalidAccessTokenException extends DomainException {
  readonly code = 'INVALID_ACCESS_TOKEN';
  readonly httpStatus = HttpStatus.UNAUTHORIZED;

  /** `tokenPresented`: a bearer token was sent but cannot be used (RFC 6750). */
  constructor({ tokenPresented = false } = {}) {
    super(
      'Invalid or missing access token',
      tokenPresented
        ? { 'WWW-Authenticate': 'Bearer error="invalid_token"' }
        : undefined,
    );
  }
}

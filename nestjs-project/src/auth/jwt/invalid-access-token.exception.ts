import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/errors/domain.exception';

export class InvalidAccessTokenException extends DomainException {
  readonly code = 'INVALID_ACCESS_TOKEN';
  readonly httpStatus = HttpStatus.UNAUTHORIZED;

  constructor(headers?: Record<string, string>) {
    super('Invalid or missing access token', headers);
  }

  /** A token was presented and rejected (RFC 6750 §3). */
  static rejectedToken(): InvalidAccessTokenException {
    return new InvalidAccessTokenException({
      'WWW-Authenticate': 'Bearer error="invalid_token"',
    });
  }
}

import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../common/errors/domain.exception';

export class InvalidOrExpiredTokenException extends DomainException {
  readonly code = 'INVALID_OR_EXPIRED_TOKEN';
  readonly httpStatus = HttpStatus.BAD_REQUEST;

  constructor() {
    super('Token is invalid or has expired');
  }
}

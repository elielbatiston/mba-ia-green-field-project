import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../common/errors/domain.exception';

export class InvalidRefreshTokenException extends DomainException {
  readonly code = 'INVALID_REFRESH_TOKEN';
  readonly httpStatus = HttpStatus.UNAUTHORIZED;

  constructor() {
    super('Invalid refresh token');
  }
}

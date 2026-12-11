import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../common/errors/domain.exception';

export class TokenReuseDetectedException extends DomainException {
  readonly code = 'TOKEN_REUSE_DETECTED';
  readonly httpStatus = HttpStatus.UNAUTHORIZED;

  constructor() {
    super('Refresh token reuse detected');
  }
}

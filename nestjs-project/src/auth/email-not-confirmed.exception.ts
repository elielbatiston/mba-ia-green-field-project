import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../common/errors/domain.exception';

export class EmailNotConfirmedException extends DomainException {
  readonly code = 'EMAIL_NOT_CONFIRMED';
  readonly httpStatus = HttpStatus.FORBIDDEN;

  constructor() {
    super('Email not confirmed');
  }
}

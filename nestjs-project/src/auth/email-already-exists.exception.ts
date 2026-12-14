import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../common/errors/domain.exception';

export class EmailAlreadyExistsException extends DomainException {
  readonly code = 'EMAIL_ALREADY_EXISTS';
  readonly httpStatus = HttpStatus.CONFLICT;

  constructor() {
    super('Email is already registered');
  }
}

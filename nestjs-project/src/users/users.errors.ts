import { HttpStatus } from '@nestjs/common';
import { DomainError } from '../common/errors/domain-error';

export class EmailAlreadyRegisteredError extends DomainError {
  constructor() {
    super(
      'EMAIL_ALREADY_REGISTERED',
      HttpStatus.CONFLICT,
      'Já existe uma conta com este e-mail.',
    );
  }
}

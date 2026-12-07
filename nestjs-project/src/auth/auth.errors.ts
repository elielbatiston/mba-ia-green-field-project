import { HttpStatus } from '@nestjs/common';
import { DomainError } from '../common/errors/domain-error';

export class InvalidCredentialsError extends DomainError {
  constructor() {
    super(
      'INVALID_CREDENTIALS',
      HttpStatus.UNAUTHORIZED,
      'E-mail ou senha inválidos.',
    );
  }
}

export class EmailNotConfirmedError extends DomainError {
  constructor() {
    super(
      'EMAIL_NOT_CONFIRMED',
      HttpStatus.FORBIDDEN,
      'Confirme seu e-mail antes de entrar na sua conta.',
    );
  }
}

export class InvalidActionTokenError extends DomainError {
  constructor() {
    super(
      'INVALID_ACTION_TOKEN',
      HttpStatus.BAD_REQUEST,
      'Link inválido, expirado ou já utilizado.',
    );
  }
}

export class InvalidRefreshTokenError extends DomainError {
  constructor() {
    super(
      'INVALID_REFRESH_TOKEN',
      HttpStatus.UNAUTHORIZED,
      'Sessão inválida ou expirada.',
    );
  }
}

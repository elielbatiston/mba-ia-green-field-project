import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../common/errors/domain.exception';

export class EmailAlreadyExistsException extends DomainException {
  readonly code = 'EMAIL_ALREADY_EXISTS';
  readonly httpStatus = HttpStatus.CONFLICT;

  constructor() {
    super('Email is already registered');
  }
}

export class InvalidOrExpiredTokenException extends DomainException {
  readonly code = 'INVALID_OR_EXPIRED_TOKEN';
  readonly httpStatus = HttpStatus.BAD_REQUEST;

  constructor() {
    super('Token is invalid or has expired');
  }
}

export class InvalidCredentialsException extends DomainException {
  readonly code = 'INVALID_CREDENTIALS';
  readonly httpStatus = HttpStatus.UNAUTHORIZED;

  constructor() {
    super('Invalid email or password');
  }
}

export class EmailNotConfirmedException extends DomainException {
  readonly code = 'EMAIL_NOT_CONFIRMED';
  readonly httpStatus = HttpStatus.FORBIDDEN;

  constructor() {
    super('Email not confirmed');
  }
}

export class InvalidRefreshTokenException extends DomainException {
  readonly code = 'INVALID_REFRESH_TOKEN';
  readonly httpStatus = HttpStatus.UNAUTHORIZED;

  constructor() {
    super('Invalid refresh token');
  }
}

export class TokenReuseDetectedException extends DomainException {
  readonly code = 'TOKEN_REUSE_DETECTED';
  readonly httpStatus = HttpStatus.UNAUTHORIZED;

  constructor() {
    super('Refresh token reuse detected');
  }
}

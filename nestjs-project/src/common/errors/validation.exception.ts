import { BadRequestException, HttpStatus } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { ERROR_CODES } from './error-codes.constants';

function toMessages(errors: ValidationError[], parent = ''): string[] {
  return errors.flatMap((error) => {
    const path = parent ? `${parent}.` : '';
    const own = Object.values(error.constraints ?? {}).map(
      (message) => `${path}${message}`,
    );
    return [
      ...own,
      ...toMessages(error.children ?? [], `${path}${error.property}`),
    ];
  });
}

export class ValidationException extends BadRequestException {
  constructor(errors: ValidationError[]) {
    super({
      statusCode: HttpStatus.BAD_REQUEST,
      error: ERROR_CODES.VALIDATION_ERROR,
      message: toMessages(errors),
    });
  }
}

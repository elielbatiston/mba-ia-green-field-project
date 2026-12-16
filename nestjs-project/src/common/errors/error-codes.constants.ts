import type { HttpStatus } from '@nestjs/common';

/**
 * Error codes produced by the global filters rather than by a
 * `DomainException` subclass (those carry their own `code`).
 */
export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  // A literal, so `ErrorCode` stays narrow; it must be the name of the status.
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS' satisfies keyof typeof HttpStatus,
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

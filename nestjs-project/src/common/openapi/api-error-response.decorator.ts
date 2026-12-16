import { ApiResponse, getSchemaPath } from '@nestjs/swagger';
import type { DomainException } from '../errors/domain.exception';
import type { ErrorCode } from '../errors/error-codes.constants';
import { ApiErrorEnvelope } from './api-error-envelope.dto';

type DomainExceptionClass = new () => DomainException;

/** A domain exception class, or a code produced by the global filters. */
export type ErrorCodeSource = DomainExceptionClass | ErrorCode;

function toCode(source: ErrorCodeSource): string {
  return typeof source === 'string' ? source : new source().code;
}

/**
 * Documents an error response as the shared envelope, with `error` narrowed
 * to the codes this response can carry.
 */
export function ApiErrorResponse(
  status: number,
  sources: readonly ErrorCodeSource[],
  description?: string,
): MethodDecorator & ClassDecorator {
  const codes = sources.map(toCode);
  return ApiResponse({
    status,
    description: description ?? codes.join(' or '),
    schema: {
      allOf: [
        { $ref: getSchemaPath(ApiErrorEnvelope) },
        { properties: { error: { type: 'string', enum: codes } } },
      ],
    },
  });
}

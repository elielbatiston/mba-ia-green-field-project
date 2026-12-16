import { ApiResponse, getSchemaPath } from '@nestjs/swagger';
import type { ApiResponseSchemaHost } from '@nestjs/swagger';
import type { DomainException } from '../errors/domain.exception';
import type { ErrorCode } from '../errors/error-codes.constants';
import { ApiErrorEnvelope } from './api-error-envelope.dto';

type DomainExceptionClass = new () => DomainException;

/** A domain exception class, or a code produced by the global filters. */
type ErrorCodeSource = DomainExceptionClass | ErrorCode;

function toCode(source: ErrorCodeSource, status: number): string {
  if (typeof source === 'string') return source;
  const { code, httpStatus } = new source();
  if (httpStatus !== status) {
    throw new Error(
      `${source.name} responds with ${httpStatus}, but is documented under ${status}`,
    );
  }
  return code;
}

/**
 * Documents an error response as the shared envelope, with `error` narrowed
 * to the codes this response can carry.
 */
export function ApiErrorResponse(
  status: number,
  sources: readonly ErrorCodeSource[],
  {
    description,
    headers,
  }: Partial<Pick<ApiResponseSchemaHost, 'description' | 'headers'>> = {},
): MethodDecorator & ClassDecorator {
  const codes = sources.map((source) => toCode(source, status));
  return ApiResponse({
    status,
    description: description ?? codes.join(' or '),
    headers,
    schema: {
      allOf: [
        { $ref: getSchemaPath(ApiErrorEnvelope) },
        { properties: { error: { type: 'string', enum: codes } } },
      ],
    },
  });
}

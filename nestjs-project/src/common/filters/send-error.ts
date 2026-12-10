import { ArgumentsHost, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';

export interface ErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
}

/**
 * Writes the uniform error body with the exception's headers. Every 401 gets
 * `WWW-Authenticate: Bearer` unless the exception supplies its own value
 * (RFC 9110 §15.5.2).
 */
export function sendError(
  host: ArgumentsHost,
  body: ErrorBody,
  headers: Record<string, string> = {},
): void {
  const response = host.switchToHttp().getResponse<Response>();
  if (body.statusCode === (HttpStatus.UNAUTHORIZED as number)) {
    response.setHeader('WWW-Authenticate', 'Bearer');
  }
  for (const [name, value] of Object.entries(headers)) {
    response.setHeader(name, value);
  }
  response.status(body.statusCode).json(body);
}

import { HttpStatus } from '@nestjs/common';
import type { Response } from 'express';

export interface ErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
}

export function sendError(
  response: Response,
  body: ErrorBody,
  headers: Record<string, string> = {},
): void {
  // RFC 9110 §15.5.2: a 401 must carry a challenge.
  if (body.statusCode === Number(HttpStatus.UNAUTHORIZED)) {
    response.setHeader('WWW-Authenticate', 'Bearer');
  }
  for (const [name, value] of Object.entries(headers)) {
    response.setHeader(name, value);
  }
  response.status(body.statusCode).json(body);
}

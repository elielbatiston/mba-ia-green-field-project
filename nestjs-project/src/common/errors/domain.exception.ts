/**
 * Base class of every domain error. Services throw subclasses of it; the
 * DomainExceptionFilter turns them into `{ statusCode, error, message }`.
 */
export abstract class DomainException extends Error {
  abstract readonly code: string;
  abstract readonly httpStatus: number;
  readonly headers?: Record<string, string>;

  constructor(message: string, headers?: Record<string, string>) {
    super(message);
    this.name = new.target.name;
    this.headers = headers;
  }
}

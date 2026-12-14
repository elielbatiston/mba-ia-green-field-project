export abstract class DomainException extends Error {
  /** Machine-readable code in SCREAMING_SNAKE_CASE. */
  abstract readonly code: string;
  abstract readonly httpStatus: number;
  readonly headers?: Record<string, string>;

  constructor(message: string, headers?: Record<string, string>) {
    super(message);
    this.name = new.target.name;
    this.headers = headers;
  }
}

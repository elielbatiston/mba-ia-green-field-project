import { QueryFailedError } from 'typeorm';

const UNIQUE_VIOLATION_CODE = '23505';

export function isUniqueViolation(
  error: unknown,
  constraintName: string,
): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const driverError = error.driverError as Error & {
    code?: string;
    constraint?: string;
  };
  return (
    driverError.code === UNIQUE_VIOLATION_CODE &&
    driverError.constraint === constraintName
  );
}

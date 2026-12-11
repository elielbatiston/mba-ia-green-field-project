import { QueryFailedError } from 'typeorm';

/** The error TypeORM raises when Postgres rejects a statement. */
export function queryFailed(
  code: string,
  constraint?: string,
): QueryFailedError {
  const driverError = Object.assign(new Error('query failed'), {
    code,
    constraint,
  });
  return new QueryFailedError('INSERT', [], driverError);
}

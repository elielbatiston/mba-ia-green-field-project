import { QueryFailedError } from 'typeorm';
import { isUniqueViolation } from './unique-violation';

function queryFailed(code: string, constraint: string): QueryFailedError {
  return new QueryFailedError(
    'INSERT',
    [],
    Object.assign(new Error('query failed'), { code, constraint }),
  );
}

describe('isUniqueViolation', () => {
  it('should be true for code 23505 on the given constraint', () => {
    const error = queryFailed('23505', 'UQ_users_email');

    expect(isUniqueViolation(error, 'UQ_users_email')).toBe(true);
  });

  it('should be false for another constraint', () => {
    const error = queryFailed('23505', 'UQ_channels_handle');

    expect(isUniqueViolation(error, 'UQ_users_email')).toBe(false);
  });

  it('should be false for another error code', () => {
    const error = queryFailed('23503', 'UQ_users_email');

    expect(isUniqueViolation(error, 'UQ_users_email')).toBe(false);
  });

  it('should be false for an error that is not a QueryFailedError', () => {
    const error = Object.assign(new Error('boom'), {
      driverError: { code: '23505', constraint: 'UQ_users_email' },
    });

    expect(isUniqueViolation(error, 'UQ_users_email')).toBe(false);
  });
});

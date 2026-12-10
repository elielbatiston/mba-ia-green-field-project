import { QueryFailedError } from 'typeorm';
import { isUniqueViolation } from './unique-violation';

describe('isUniqueViolation', () => {
  const failure = (code: string, constraint: string) =>
    new QueryFailedError(
      'INSERT',
      [],
      Object.assign(new Error('failed'), { code, constraint }),
    );

  it('should be true for code 23505 with the matching constraint', () => {
    expect(
      isUniqueViolation(failure('23505', 'UQ_users_email'), 'UQ_users_email'),
    ).toBe(true);
  });

  it('should be false for another constraint', () => {
    expect(
      isUniqueViolation(failure('23505', 'UQ_other'), 'UQ_users_email'),
    ).toBe(false);
  });

  it('should be false for another error code', () => {
    expect(
      isUniqueViolation(failure('23503', 'UQ_users_email'), 'UQ_users_email'),
    ).toBe(false);
  });

  it('should be false for errors that are not query failures', () => {
    expect(
      isUniqueViolation(
        { code: '23505', constraint: 'UQ_users_email' },
        'UQ_users_email',
      ),
    ).toBe(false);
  });
});

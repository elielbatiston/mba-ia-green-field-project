import { createMockArgumentsHost } from '../../../test/utils/mock-arguments-host';
import { DomainException } from '../errors/domain.exception';
import { DomainExceptionFilter } from './domain-exception.filter';

class SampleException extends DomainException {
  readonly code = 'SAMPLE_CODE';

  constructor(
    readonly httpStatus: number,
    headers?: Record<string, string>,
  ) {
    super('Sample message', headers);
  }
}

describe('DomainExceptionFilter', () => {
  const filter = new DomainExceptionFilter();

  it('should map the exception to its status, code and message', () => {
    const { host, response } = createMockArgumentsHost();

    filter.catch(new SampleException(409), host);

    expect(response.statusCode).toBe(409);
    expect(response.body).toEqual({
      statusCode: 409,
      error: 'SAMPLE_CODE',
      message: 'Sample message',
    });
    expect(response.headers).toEqual({});
  });

  it('should apply the exception headers', () => {
    const { host, response } = createMockArgumentsHost();

    filter.catch(new SampleException(409, { 'X-Sample': 'yes' }), host);

    expect(response.headers).toEqual({ 'X-Sample': 'yes' });
  });

  it('should set WWW-Authenticate: Bearer on a 401 by default', () => {
    const { host, response } = createMockArgumentsHost();

    filter.catch(new SampleException(401), host);

    expect(response.headers['WWW-Authenticate']).toBe('Bearer');
  });

  it('should keep the WWW-Authenticate value supplied by the exception', () => {
    const { host, response } = createMockArgumentsHost();
    const value = 'Bearer error="invalid_token"';

    filter.catch(new SampleException(401, { 'WWW-Authenticate': value }), host);

    expect(response.headers['WWW-Authenticate']).toBe(value);
  });
});

import { ArgumentsHost } from '@nestjs/common';
import { DomainException } from '../errors/domain.exception';
import { DomainExceptionFilter } from './domain-exception.filter';
import { createHttpHostMock } from '../../../test/utils/create-http-host-mock';

class ConflictError extends DomainException {
  readonly code = 'THING_EXISTS';
  readonly httpStatus = 409;
}

class UnauthorizedError extends DomainException {
  readonly code = 'BAD_TOKEN';
  readonly httpStatus = 401;
}

describe('DomainExceptionFilter', () => {
  const filter = new DomainExceptionFilter();
  let response: ReturnType<typeof createHttpHostMock>['response'];
  let host: ArgumentsHost;

  beforeEach(() => {
    ({ response, host } = createHttpHostMock());
  });

  it('should map the exception to its status, code and message', () => {
    filter.catch(new ConflictError('Thing already exists'), host);

    expect(response.status).toHaveBeenCalledWith(409);
    expect(response.json).toHaveBeenCalledWith({
      statusCode: 409,
      error: 'THING_EXISTS',
      message: 'Thing already exists',
    });
    expect(response.setHeader).not.toHaveBeenCalled();
  });

  it('should apply the exception headers', () => {
    filter.catch(new ConflictError('x', { 'X-Custom': 'yes' }), host);

    expect(response.setHeader).toHaveBeenCalledWith('X-Custom', 'yes');
  });

  it('should add the default Bearer challenge on a 401', () => {
    filter.catch(new UnauthorizedError('nope'), host);

    expect(response.setHeader).toHaveBeenCalledWith(
      'WWW-Authenticate',
      'Bearer',
    );
  });

  it('should let the exception override the challenge', () => {
    const challenge = 'Bearer error="invalid_token"';

    filter.catch(
      new UnauthorizedError('nope', { 'WWW-Authenticate': challenge }),
      host,
    );

    expect(response.setHeader).toHaveBeenLastCalledWith(
      'WWW-Authenticate',
      challenge,
    );
  });
});

import {
  HttpException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { createMockArgumentsHost } from '../../../test/utils/mock-arguments-host';
import { ValidationException } from '../errors/validation.exception';
import { HttpExceptionFilter } from './http-exception.filter';

describe('HttpExceptionFilter', () => {
  const filter = new HttpExceptionFilter();

  it.each([
    [new NotFoundException(), 404, 'NOT_FOUND'],
    [new UnauthorizedException(), 401, 'UNAUTHORIZED'],
    [new HttpException('slow down', 429), 429, 'TOO_MANY_REQUESTS'],
  ])(
    'should derive the code from the status (%#)',
    (exception, status, code) => {
      const { host, response } = createMockArgumentsHost();

      filter.catch(exception, host);

      expect(response.statusCode).toBe(status);
      expect(response.body).toMatchObject({ statusCode: status, error: code });
    },
  );

  it('should preserve the validation message array', () => {
    const { host, response } = createMockArgumentsHost();

    filter.catch(new ValidationException(['a is wrong', 'b is wrong']), host);

    expect(response.body).toEqual({
      statusCode: 400,
      error: 'VALIDATION_ERROR',
      message: ['a is wrong', 'b is wrong'],
    });
  });

  it('should set WWW-Authenticate: Bearer on a 401', () => {
    const { host, response } = createMockArgumentsHost();

    filter.catch(new UnauthorizedException(), host);

    expect(response.headers['WWW-Authenticate']).toBe('Bearer');
  });
});

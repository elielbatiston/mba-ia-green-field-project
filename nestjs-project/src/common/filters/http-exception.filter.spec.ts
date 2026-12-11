import {
  ArgumentsHost,
  HttpException,
  HttpStatus,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ValidationException } from '../errors/validation.exception';
import { HttpExceptionFilter } from './http-exception.filter';
import { createHttpHostMock } from '../../../test/utils/create-http-host-mock';

describe('HttpExceptionFilter', () => {
  const filter = new HttpExceptionFilter();
  let response: ReturnType<typeof createHttpHostMock>['response'];
  let host: ArgumentsHost;

  beforeEach(() => {
    ({ response, host } = createHttpHostMock());
  });

  it.each([
    [new NotFoundException(), 404, 'NOT_FOUND'],
    [new UnauthorizedException(), 401, 'UNAUTHORIZED'],
    [
      new HttpException('slow down', HttpStatus.TOO_MANY_REQUESTS),
      429,
      'TOO_MANY_REQUESTS',
    ],
  ])('should map %s to a status-derived code', (exception, status, code) => {
    filter.catch(exception, host);

    expect(response.status).toHaveBeenCalledWith(status);
    expect(response.json).toHaveBeenCalledWith({
      statusCode: status,
      error: code,
      message: exception.message,
    });
  });

  it('should preserve the validation message array, including nested ones', () => {
    const exception = new ValidationException([
      { property: 'email', constraints: { isEmail: 'email must be an email' } },
      {
        property: 'profile',
        children: [
          {
            property: 'name',
            constraints: { isString: 'name must be a string' },
          },
        ],
      },
    ]);

    filter.catch(exception, host);

    expect(response.json).toHaveBeenCalledWith({
      statusCode: 400,
      error: 'VALIDATION_ERROR',
      message: ['email must be an email', 'profile.name must be a string'],
    });
  });

  it('should add the Bearer challenge on a 401', () => {
    filter.catch(new UnauthorizedException(), host);

    expect(response.setHeader).toHaveBeenCalledWith(
      'WWW-Authenticate',
      'Bearer',
    );
  });
});

import { ArgumentsHost, Logger } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { AllExceptionsFilter } from './all-exceptions.filter';

describe('AllExceptionsFilter', () => {
  const reply = jest.fn();
  const response = {};
  const host = {
    switchToHttp: () => ({ getResponse: () => response }),
  } as unknown as ArgumentsHost;
  const filter = new AllExceptionsFilter({
    httpAdapter: { reply },
  } as unknown as HttpAdapterHost);
  let logError: jest.SpyInstance;

  beforeEach(() => {
    reply.mockClear();
    logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => {
    logError.mockRestore();
  });

  it('should reply 500 without exposing the original error, and log it', () => {
    filter.catch(new Error('password for db is hunter2'), host);

    expect(reply).toHaveBeenCalledWith(
      response,
      {
        statusCode: 500,
        error: 'INTERNAL_ERROR',
        message: 'Internal server error',
      },
      500,
    );
    expect(logError).toHaveBeenCalledWith(
      'Unhandled exception',
      expect.stringContaining('hunter2'),
    );
  });
});

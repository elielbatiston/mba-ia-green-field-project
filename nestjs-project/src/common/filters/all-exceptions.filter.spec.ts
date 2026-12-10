import { Logger } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { createMockArgumentsHost } from '../../../test/utils/mock-arguments-host';
import { AllExceptionsFilter } from './all-exceptions.filter';

describe('AllExceptionsFilter', () => {
  const reply = jest.fn();
  const filter = new AllExceptionsFilter({
    httpAdapter: { reply },
  } as unknown as HttpAdapterHost);
  let logError: jest.SpyInstance;

  beforeEach(() => {
    reply.mockReset();
    logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => logError.mockRestore());

  it('should answer 500 INTERNAL_ERROR without exposing the message', () => {
    const { host, response } = createMockArgumentsHost();

    filter.catch(new Error('password=hunter2'), host);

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
      expect.stringContaining('password=hunter2'),
    );
  });

  it('should keep the status of an exposed client error', () => {
    const { host, response } = createMockArgumentsHost();

    filter.catch(
      { statusCode: 413, message: 'request entity too large', expose: true },
      host,
    );

    expect(reply).toHaveBeenCalledWith(
      response,
      {
        statusCode: 413,
        error: 'PAYLOAD_TOO_LARGE',
        message: 'request entity too large',
      },
      413,
    );
    expect(logError).not.toHaveBeenCalled();
  });
});

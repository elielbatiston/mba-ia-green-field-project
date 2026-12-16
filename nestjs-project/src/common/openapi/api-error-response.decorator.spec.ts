import { Controller, Get, HttpStatus, INestApplication } from '@nestjs/common';
import type { ResponseObject } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import { DomainException } from '../errors/domain.exception';
import { ApiErrorResponse } from './api-error-response.decorator';
import { buildOpenApiDocument } from './openapi';

class ThingExistsException extends DomainException {
  readonly code = 'THING_EXISTS';
  readonly httpStatus = HttpStatus.CONFLICT;

  constructor() {
    super('Thing exists');
  }
}

class ThingLockedException extends DomainException {
  readonly code = 'THING_LOCKED';
  readonly httpStatus = HttpStatus.CONFLICT;

  constructor() {
    super('Thing locked');
  }
}

@Controller('things')
class ThingsController {
  @Get()
  @ApiErrorResponse(HttpStatus.CONFLICT, [
    ThingExistsException,
    ThingLockedException,
  ])
  @ApiErrorResponse(HttpStatus.BAD_REQUEST, ['VALIDATION_ERROR'], 'Bad input')
  list(): string[] {
    return [];
  }
}

function narrowedTo(codes: string[]) {
  return {
    allOf: [
      { $ref: '#/components/schemas/ApiErrorEnvelope' },
      { properties: { error: { type: 'string', enum: codes } } },
    ],
  };
}

describe('ApiErrorResponse', () => {
  let app: INestApplication;
  let responses: Record<string, ResponseObject>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ThingsController],
    }).compile();
    app = moduleRef.createNestApplication();
    const document = buildOpenApiDocument(app);
    responses = document.paths['/things'].get?.responses as Record<
      string,
      ResponseObject
    >;
  });

  afterAll(async () => {
    await app.close();
  });

  it('should narrow error to the codes of the given exception classes', () => {
    expect(responses['409'].content?.['application/json'].schema).toEqual(
      narrowedTo(['THING_EXISTS', 'THING_LOCKED']),
    );
  });

  it('should reject an exception class documented under another status', () => {
    expect(() => ApiErrorResponse(400, [ThingExistsException])).toThrow(
      'ThingExistsException responds with 409, but is documented under 400',
    );
  });

  it('should use the codes as the description when none is given', () => {
    expect(responses['409'].description).toBe('THING_EXISTS or THING_LOCKED');
  });

  it('should accept codes from the global filters and a custom description', () => {
    expect(responses['400']).toMatchObject({
      description: 'Bad input',
      content: {
        'application/json': {
          schema: narrowedTo(['VALIDATION_ERROR']),
        },
      },
    });
  });
});

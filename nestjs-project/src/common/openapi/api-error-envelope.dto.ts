import { ApiProperty } from '@nestjs/swagger';
import type { ErrorBody } from '../filters/error-response';

/** Body of every error response, as produced by the global exception filters. */
export class ApiErrorEnvelope implements ErrorBody {
  @ApiProperty({ example: 400 })
  statusCode: number;

  @ApiProperty({ example: 'VALIDATION_ERROR' })
  error: string;

  @ApiProperty({
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    example: 'Human readable description',
  })
  message: string | string[];
}

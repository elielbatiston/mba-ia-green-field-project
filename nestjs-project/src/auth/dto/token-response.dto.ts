import { ApiProperty } from '@nestjs/swagger';

export class TokenResponseDto {
  @ApiProperty({ description: 'JWT to send as `Authorization: Bearer`.' })
  accessToken: string;

  @ApiProperty({ enum: ['Bearer'] })
  tokenType: 'Bearer';

  @ApiProperty({
    description: 'Lifetime of the access token, in seconds.',
    example: 900,
  })
  expiresIn: number;
}

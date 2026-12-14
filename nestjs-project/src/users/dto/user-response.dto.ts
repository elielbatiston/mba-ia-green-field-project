import { ApiProperty } from '@nestjs/swagger';
import type { Channel } from '../../channels/channel.entity';
import { ChannelResponseDto } from '../../channels/dto/channel-response.dto';
import type { User } from '../user.entity';

export class UserResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'email', example: 'ana@mail.com' })
  email: string;

  @ApiProperty({
    type: String,
    format: 'date-time',
    required: false,
    nullable: true,
  })
  emailConfirmedAt: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ type: () => ChannelResponseDto })
  channel: ChannelResponseDto;

  /** Copies field by field, so no other column of the entity can leak. */
  static from(user: User, channel: Channel): UserResponseDto {
    return {
      id: user.id,
      email: user.email,
      emailConfirmedAt: user.emailConfirmedAt?.toISOString() ?? null,
      createdAt: user.createdAt.toISOString(),
      channel: ChannelResponseDto.from(channel),
    };
  }
}

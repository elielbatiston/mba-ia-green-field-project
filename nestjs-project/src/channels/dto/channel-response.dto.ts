import { ApiProperty } from '@nestjs/swagger';
import type { Channel } from '../channel.entity';

export class ChannelResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'ana' })
  handle: string;

  @ApiProperty({ example: 'ana' })
  name: string;

  @ApiProperty({ type: String, required: false, nullable: true })
  description: string | null;

  static from(channel: Channel): ChannelResponseDto {
    return {
      id: channel.id,
      handle: channel.handle,
      name: channel.name,
      description: channel.description,
    };
  }
}

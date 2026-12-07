import { Module } from '@nestjs/common';
import { CHANNELS_REPOSITORY } from './channels.repository';
import { TypeOrmChannelsRepository } from './typeorm-channels.repository';

@Module({
  providers: [
    { provide: CHANNELS_REPOSITORY, useClass: TypeOrmChannelsRepository },
  ],
  exports: [CHANNELS_REPOSITORY],
})
export class ChannelsModule {}

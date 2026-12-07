import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Channel } from './channel.entity';
import { type ChannelsRepository } from './channels.repository';

@Injectable()
export class TypeOrmChannelsRepository implements ChannelsRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  private get repository(): Repository<Channel> {
    return this.dataSource.getRepository(Channel);
  }

  isNameTaken(name: string): Promise<boolean> {
    return this.repository.existsBy({ name });
  }

  findByUserId(userId: string): Promise<Channel | null> {
    return this.repository.findOneBy({ userId });
  }
}

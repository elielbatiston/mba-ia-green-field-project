import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { buildBaseHandle, withRandomSuffix } from './channel-handle';
import { Channel } from './channel.entity';
import { ChannelHandleUnavailableException } from './channels.errors';

/** The base handle plus 4 suffixed candidates (TD-22). */
const HANDLE_CANDIDATES = 5;

@Injectable()
export class ChannelsService {
  constructor(
    @InjectRepository(Channel)
    private readonly channels: Repository<Channel>,
  ) {}

  async createForUser(
    manager: EntityManager | undefined,
    userId: string,
    email: string,
  ): Promise<Channel> {
    const repository = manager ? manager.getRepository(Channel) : this.channels;
    const handle = await this.findFreeHandle(repository, email);
    return repository.save(
      repository.create({ userId, handle, name: handle, description: null }),
    );
  }

  findByUserId(userId: string): Promise<Channel | null> {
    return this.channels.findOneBy({ userId });
  }

  private async findFreeHandle(
    repository: Repository<Channel>,
    email: string,
  ): Promise<string> {
    const base = buildBaseHandle(email);
    for (let attempt = 0; attempt < HANDLE_CANDIDATES; attempt++) {
      const candidate = attempt === 0 ? base : withRandomSuffix(base);
      if (!(await repository.existsBy({ handle: candidate }))) {
        return candidate;
      }
    }
    throw new ChannelHandleUnavailableException();
  }
}

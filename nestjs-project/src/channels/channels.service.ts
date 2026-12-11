import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { buildBaseHandle, withRandomSuffix } from './channel-handle';
import { ChannelHandleUnavailableException } from './channel-handle-unavailable.exception';
import { Channel } from './channel.entity';

const SUFFIXED_CANDIDATES = 4;

@Injectable()
export class ChannelsService {
  constructor(
    @InjectRepository(Channel)
    private readonly channelsRepository: Repository<Channel>,
  ) {}

  /**
   * Runs in the caller's transaction. A handle taken concurrently still fails
   * on `UQ_channels_handle`, so the caller must retry the whole transaction.
   */
  async createForUser(
    manager: EntityManager,
    userId: string,
    email: string,
  ): Promise<Channel> {
    const repository = manager.getRepository(Channel);
    const handle = await this.findFreeHandle(repository, email);
    return repository.save(
      repository.create({ userId, handle, name: handle, description: null }),
    );
  }

  findByUserId(userId: string): Promise<Channel | null> {
    return this.channelsRepository.findOneBy({ userId });
  }

  private async findFreeHandle(
    repository: Repository<Channel>,
    email: string,
  ): Promise<string> {
    const base = buildBaseHandle(email);
    const candidates = [
      base,
      ...Array.from({ length: SUFFIXED_CANDIDATES }, () =>
        withRandomSuffix(base),
      ),
    ];
    for (const handle of candidates) {
      if (!(await repository.existsBy({ handle }))) {
        return handle;
      }
    }
    throw new ChannelHandleUnavailableException();
  }
}

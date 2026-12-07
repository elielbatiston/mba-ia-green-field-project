import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import {
  ActionTokenType,
  UserActionToken,
} from '../entities/user-action-token.entity';
import { type ActionTokensRepository } from './action-tokens.repository';

@Injectable()
export class TypeOrmActionTokensRepository implements ActionTokensRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  private get repository(): Repository<UserActionToken> {
    return this.dataSource.getRepository(UserActionToken);
  }

  async insert(token: UserActionToken): Promise<void> {
    await this.repository.insert(token);
  }

  findByHash(
    tokenHash: string,
    type: ActionTokenType,
  ): Promise<UserActionToken | null> {
    return this.repository.findOneBy({ tokenHash, type });
  }

  async invalidateUnused(
    userId: string,
    type: ActionTokenType,
    now: Date,
  ): Promise<void> {
    await this.repository.update(
      { userId, type, consumedAt: IsNull() },
      { consumedAt: now },
    );
  }

  async markConsumed(id: string, now: Date): Promise<boolean> {
    const result = await this.repository.update(
      { id, consumedAt: IsNull() },
      { consumedAt: now },
    );
    return (result.affected ?? 0) > 0;
  }
}

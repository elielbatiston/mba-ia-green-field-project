import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { RefreshToken } from '../entities/refresh-token.entity';
import { type RefreshTokensRepository } from './refresh-tokens.repository';

@Injectable()
export class TypeOrmRefreshTokensRepository implements RefreshTokensRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  private get repository(): Repository<RefreshToken> {
    return this.dataSource.getRepository(RefreshToken);
  }

  async insert(token: RefreshToken): Promise<void> {
    await this.repository.insert(token);
  }

  findByHash(tokenHash: string): Promise<RefreshToken | null> {
    return this.repository.findOneBy({ tokenHash });
  }

  async revokeIfActive(id: string, now: Date): Promise<boolean> {
    const result = await this.repository.update(
      { id, revokedAt: IsNull() },
      { revokedAt: now },
    );
    return (result.affected ?? 0) > 0;
  }

  async revokeFamily(familyId: string, now: Date): Promise<void> {
    await this.repository.update(
      { familyId, revokedAt: IsNull() },
      { revokedAt: now },
    );
  }

  async revokeAllForUser(userId: string, now: Date): Promise<void> {
    await this.repository.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: now },
    );
  }
}

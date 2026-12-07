import { randomUUID } from 'node:crypto';
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  Unique,
} from 'typeorm';
import { User } from '../../users/user.entity';

export interface CreateRefreshTokenProps {
  userId: string;
  familyId: string;
  tokenHash: string;
  ttlMs: number;
  now: Date;
}

/**
 * Refresh token opaco e rotativo. Tokens rotacionados compartilham um `familyId`;
 * se um token já revogado é reapresentado, toda a família é revogada (detecção de reuso).
 */
@Entity('refresh_tokens')
@Unique('uq_refresh_tokens_hash', ['tokenHash'])
@Index('idx_refresh_tokens_family_id', ['familyId'])
export class RefreshToken {
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_refresh_tokens_user_id',
  })
  user?: User;

  @Column({ name: 'family_id', type: 'uuid' })
  familyId!: string;

  @Column({ name: 'token_hash', type: 'varchar', length: 64 })
  tokenHash!: string;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt!: Date | null;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  static create(props: CreateRefreshTokenProps): RefreshToken {
    const token = new RefreshToken();
    token.id = randomUUID();
    token.userId = props.userId;
    token.familyId = props.familyId;
    token.tokenHash = props.tokenHash;
    token.expiresAt = new Date(props.now.getTime() + props.ttlMs);
    token.revokedAt = null;
    token.createdAt = props.now;
    return token;
  }

  isRevoked(): boolean {
    return this.revokedAt !== null;
  }

  isActiveAt(now: Date): boolean {
    return !this.isRevoked() && this.expiresAt.getTime() > now.getTime();
  }
}

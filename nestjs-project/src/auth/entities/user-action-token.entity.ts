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

/** Tokens de uso único enviados por e-mail. */
export enum ActionTokenType {
  EMAIL_CONFIRMATION = 'email_confirmation',
  PASSWORD_RESET = 'password_reset',
}

export interface CreateUserActionTokenProps {
  userId: string;
  type: ActionTokenType;
  tokenHash: string;
  ttlMs: number;
  now: Date;
}

@Entity('user_action_tokens')
@Unique('uq_user_action_tokens_hash', ['tokenHash'])
@Index('idx_user_action_tokens_user_type', ['userId', 'type'])
export class UserActionToken {
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_user_action_tokens_user_id',
  })
  user?: User;

  @Column({ type: 'varchar', length: 32 })
  type!: ActionTokenType;

  @Column({ name: 'token_hash', type: 'varchar', length: 64 })
  tokenHash!: string;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ name: 'consumed_at', type: 'timestamptz', nullable: true })
  consumedAt!: Date | null;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  static create(props: CreateUserActionTokenProps): UserActionToken {
    const token = new UserActionToken();
    token.id = randomUUID();
    token.userId = props.userId;
    token.type = props.type;
    token.tokenHash = props.tokenHash;
    token.expiresAt = new Date(props.now.getTime() + props.ttlMs);
    token.consumedAt = null;
    token.createdAt = props.now;
    return token;
  }

  isUsableAt(now: Date): boolean {
    return this.consumedAt === null && this.expiresAt.getTime() > now.getTime();
  }
}

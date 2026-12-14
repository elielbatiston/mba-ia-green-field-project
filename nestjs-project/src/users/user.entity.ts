import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { RefreshToken } from '../auth/entities/refresh-token.entity';
import { UserActionToken } from '../auth/entities/user-action-token.entity';
import { Channel } from '../channels/channel.entity';
import { USERS_EMAIL_CONSTRAINT } from './users.constants';

@Entity('users')
@Unique(USERS_EMAIL_CONSTRAINT, ['email'])
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Stored trimmed and lowercased. */
  @Column({ type: 'varchar', length: 254 })
  email: string;

  /** Argon2id PHC string. */
  @Column({
    name: 'password_hash',
    type: 'varchar',
    length: 255,
    select: false,
  })
  passwordHash: string;

  /** Null while the email is unconfirmed. */
  @Column({ name: 'email_confirmed_at', type: 'timestamptz', nullable: true })
  emailConfirmedAt: Date | null;

  @OneToOne(() => Channel, (channel) => channel.user, { lazy: true })
  channel: Promise<Channel | null>;

  @OneToMany(() => UserActionToken, (token) => token.user, { lazy: true })
  actionTokens: Promise<UserActionToken[]>;

  @OneToMany(() => RefreshToken, (token) => token.user, { lazy: true })
  refreshTokens: Promise<RefreshToken[]>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

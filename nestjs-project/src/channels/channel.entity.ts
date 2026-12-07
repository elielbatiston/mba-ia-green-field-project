import { randomUUID } from 'node:crypto';
import {
  Column,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  Unique,
} from 'typeorm';
import { User } from '../users/user.entity';

export interface CreateChannelProps {
  userId: string;
  name: string;
  now: Date;
}

@Entity('channels')
@Unique('uq_channels_user_id', ['userId'])
@Unique('uq_channels_name', ['name'])
export class Channel {
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_channels_user_id',
  })
  user?: User;

  @Column({ type: 'varchar', length: 50 })
  name!: string;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  static create(props: CreateChannelProps): Channel {
    const channel = new Channel();
    channel.id = randomUUID();
    channel.userId = props.userId;
    channel.name = props.name;
    channel.createdAt = props.now;
    return channel;
  }
}

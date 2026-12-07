import { randomUUID } from 'node:crypto';
import { Column, Entity, PrimaryColumn, Unique } from 'typeorm';

export interface CreateUserProps {
  email: string;
  passwordHash: string;
  now: Date;
}

@Entity('users')
@Unique('uq_users_email', ['email'])
export class User {
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  @Column({ type: 'varchar', length: 254 })
  email!: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 255 })
  passwordHash!: string;

  @Column({ name: 'email_confirmed_at', type: 'timestamptz', nullable: true })
  emailConfirmedAt!: Date | null;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Column({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  static create(props: CreateUserProps): User {
    const user = new User();
    user.id = randomUUID();
    user.email = props.email;
    user.passwordHash = props.passwordHash;
    user.emailConfirmedAt = null;
    user.createdAt = props.now;
    user.updatedAt = props.now;
    return user;
  }

  get isEmailConfirmed(): boolean {
    return this.emailConfirmedAt !== null;
  }

  confirmEmail(now: Date): void {
    if (this.isEmailConfirmed) {
      return;
    }
    this.emailConfirmedAt = now;
    this.updatedAt = now;
  }

  changePasswordHash(passwordHash: string, now: Date): void {
    this.passwordHash = passwordHash;
    this.updatedAt = now;
  }
}

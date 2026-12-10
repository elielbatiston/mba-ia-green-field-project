import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, Repository } from 'typeorm';
import { InvalidAccessTokenException } from '../auth/jwt/jwt.errors';
import { ChannelsService } from '../channels/channels.service';
import { User } from './user.entity';
import { UserResponse, toUserResponse } from './user.response';

/** Writes accept the caller's EntityManager so they can join its transaction. */
@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly channels: ChannelsService,
  ) {}

  create(
    manager: EntityManager | undefined,
    data: { email: string; passwordHash: string },
  ): Promise<User> {
    const repository = this.repository(manager);
    return repository.save(
      repository.create({ ...data, emailConfirmedAt: null }),
    );
  }

  findById(id: string): Promise<User | null> {
    return this.users.findOneBy({ id });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.users.findOneBy({ email });
  }

  findByEmailWithPassword(email: string): Promise<User | null> {
    return this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
      .getOne();
  }

  /** Keeps the first confirmation time when the email is already confirmed. */
  async markEmailConfirmed(
    manager: EntityManager | undefined,
    userId: string,
  ): Promise<void> {
    await this.repository(manager).update(
      { id: userId, emailConfirmedAt: IsNull() },
      { emailConfirmedAt: () => 'now()' },
    );
  }

  async updatePasswordHash(
    manager: EntityManager | undefined,
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    await this.repository(manager).update({ id: userId }, { passwordHash });
  }

  /** Profile of the authenticated user, whose account may be gone by now. */
  async getProfile(userId: string): Promise<UserResponse> {
    const user = await this.findById(userId);
    if (!user) {
      throw new InvalidAccessTokenException({ tokenPresented: true });
    }
    const channel = await this.channels.findByUserId(userId);
    if (!channel) {
      throw new Error(`User ${userId} has no channel`);
    }
    return toUserResponse(user, channel);
  }

  private repository(manager?: EntityManager): Repository<User> {
    return manager ? manager.getRepository(User) : this.users;
  }
}

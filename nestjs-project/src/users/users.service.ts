import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, FindOptionsWhere, IsNull, Repository } from 'typeorm';
import { InvalidAccessTokenException } from '../auth/jwt/invalid-access-token.exception';
import { ChannelsService } from '../channels/channels.service';
import { UserResponseDto } from './dto/user-response.dto';
import { User } from './user.entity';

/**
 * Writes accept the caller's EntityManager so they can join its transaction.
 */
@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly channelsService: ChannelsService,
  ) {}

  create(
    manager: EntityManager | undefined,
    data: Pick<User, 'email' | 'passwordHash'>,
  ): Promise<User> {
    const repository = this.repositoryFor(manager);
    return repository.save(repository.create(data));
  }

  findById(id: string): Promise<User | null> {
    return this.usersRepository.findOneBy({ id });
  }

  /** The profile of the user an access token was issued to. */
  async getProfile(userId: string): Promise<UserResponseDto> {
    const [user, channel] = await Promise.all([
      this.findById(userId),
      this.channelsService.findByUserId(userId),
    ]);
    if (!user) {
      throw InvalidAccessTokenException.rejectedToken();
    }
    // Registration creates both together: this is corrupted data, not a 401.
    if (!channel) {
      throw new Error(`User ${userId} has no channel`);
    }
    return UserResponseDto.from(user, channel);
  }

  findByEmail(email: string): Promise<User | null> {
    return this.usersRepository.findOneBy({ email });
  }

  findByEmailWithPassword(email: string): Promise<User | null> {
    return this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
      .getOne();
  }

  /** Keeps the first confirmation timestamp. */
  async markEmailConfirmed(
    manager: EntityManager | undefined,
    userId: string,
  ): Promise<void> {
    await this.repositoryFor(manager).update(
      { id: userId, emailConfirmedAt: IsNull() },
      { emailConfirmedAt: () => 'now()' },
    );
  }

  async updatePasswordHash(
    manager: EntityManager | undefined,
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    await this.repositoryFor(manager).update({ id: userId }, { passwordHash });
  }

  /**
   * Locks the user row until the caller's transaction ends. Returns null if the
   * row does not match `expected`, also when a concurrent transaction changes it
   * while this one waits.
   */
  lockById(
    manager: EntityManager,
    userId: string,
    expected?: Pick<FindOptionsWhere<User>, 'passwordHash'>,
  ): Promise<User | null> {
    return manager.findOne(User, {
      where: { ...expected, id: userId },
      lock: { mode: 'pessimistic_write' },
    });
  }

  private repositoryFor(manager?: EntityManager): Repository<User> {
    return manager?.getRepository(User) ?? this.usersRepository;
  }
}

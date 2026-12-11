import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, Repository } from 'typeorm';
import { User } from './user.entity';

/**
 * Writes accept the caller's EntityManager so they can join its transaction.
 */
@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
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

  /** Locks the user row until the caller's transaction ends. */
  lockById(manager: EntityManager, userId: string): Promise<User | null> {
    return manager.findOne(User, {
      where: { id: userId },
      lock: { mode: 'pessimistic_write' },
    });
  }

  private repositoryFor(manager?: EntityManager): Repository<User> {
    return manager?.getRepository(User) ?? this.usersRepository;
  }
}

import { Module } from '@nestjs/common';
import { TypeOrmUsersRepository } from './typeorm-users.repository';
import { USERS_REPOSITORY } from './users.repository';

@Module({
  providers: [{ provide: USERS_REPOSITORY, useClass: TypeOrmUsersRepository }],
  exports: [USERS_REPOSITORY],
})
export class UsersModule {}

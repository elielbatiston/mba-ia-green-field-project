import { DataSource } from 'typeorm';
import { User } from '../../src/users/user.entity';

/** Saves a minimal valid user and returns its id. */
export async function insertUser(
  dataSource: DataSource,
  email = 'ana@example.com',
): Promise<string> {
  const user = await dataSource
    .getRepository(User)
    .save({ email, passwordHash: 'hash' });
  return user.id;
}

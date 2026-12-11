import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { User } from '../../src/users/user.entity';

/** Confirms the email without going through the emailed token. */
export async function confirmUser(
  app: INestApplication,
  email: string,
): Promise<void> {
  await app
    .get(DataSource)
    .getRepository(User)
    .update({ email }, { emailConfirmedAt: new Date() });
}

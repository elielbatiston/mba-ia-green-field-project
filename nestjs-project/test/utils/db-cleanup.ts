import { INestApplicationContext } from '@nestjs/common';
import { DataSource } from 'typeorm';

/** Empties every table the application writes to. */
export async function cleanDatabase(
  app: Pick<INestApplicationContext, 'get'>,
): Promise<void> {
  await app
    .get(DataSource)
    .query(
      'TRUNCATE users, channels, user_action_tokens, refresh_tokens RESTART IDENTITY CASCADE',
    );
}

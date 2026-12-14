import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

/** Empties every table of the app, for the e2e `beforeEach`. */
export async function cleanDatabase(app: INestApplication): Promise<void> {
  await app
    .get(DataSource)
    .query(
      'TRUNCATE users, channels, user_action_tokens, refresh_tokens RESTART IDENTITY CASCADE',
    );
}

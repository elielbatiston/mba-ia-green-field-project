import { DataSource } from 'typeorm';

/** Backdates the expiry of every action token. */
export async function expireActionTokens(
  dataSource: DataSource,
): Promise<void> {
  await dataSource.query(
    `UPDATE user_action_tokens SET expires_at = now() - interval '1 second'`,
  );
}

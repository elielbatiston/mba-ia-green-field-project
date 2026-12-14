import { DataSource } from 'typeorm';

/** Backdates every revocation, putting past rotations outside the grace window. */
export async function leaveGraceWindow(dataSource: DataSource): Promise<void> {
  await dataSource.query(
    `UPDATE refresh_tokens SET revoked_at = revoked_at - interval '1 minute'`,
  );
}

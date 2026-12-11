import { DataSource, EntityManager } from 'typeorm';

/** Runs `work` in a transaction that is always rolled back. */
export async function rolledBack(
  dataSource: DataSource,
  work: (manager: EntityManager) => Promise<unknown>,
): Promise<void> {
  const rollback = new Error('rollback');
  await expect(
    dataSource.transaction(async (manager) => {
      await work(manager);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
}

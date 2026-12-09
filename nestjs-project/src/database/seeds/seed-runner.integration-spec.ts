import { DataSource } from 'typeorm';
import { createTestDataSource } from '../../../test/utils/create-test-data-source';
import { SeedRunner } from './seed-runner';
import { Seeder } from './seeder.interface';

describe('SeedRunner (integration)', () => {
  let dataSource: DataSource;

  beforeAll(async () => {
    dataSource = createTestDataSource();
    await dataSource.initialize();
    await dataSource.query(
      'CREATE TABLE IF NOT EXISTS seed_probe (name text PRIMARY KEY)',
    );
  });

  beforeEach(async () => {
    await dataSource.query('DELETE FROM seed_probe');
  });

  afterAll(async () => {
    await dataSource.query('DROP TABLE IF EXISTS seed_probe');
    await dataSource.destroy();
  });

  it('should roll back the failing seeder but keep earlier seeders', async () => {
    const ok: Seeder = {
      name: 'ok',
      run: async (m) =>
        void (await m.query(`INSERT INTO seed_probe VALUES ('ok')`)),
    };
    const failing: Seeder = {
      name: 'failing',
      run: async (m) => {
        await m.query(`INSERT INTO seed_probe VALUES ('partial')`);
        throw new Error('boom');
      },
    };

    await expect(
      new SeedRunner(dataSource, [ok, failing], 'test').run(),
    ).rejects.toThrow('boom');

    const rows: { name: string }[] = await dataSource.query(
      'SELECT name FROM seed_probe',
    );
    expect(rows.map((r) => r.name)).toEqual(['ok']);
  });
});

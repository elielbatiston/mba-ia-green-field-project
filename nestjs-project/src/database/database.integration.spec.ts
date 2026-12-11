import { TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { compileWithDatabase } from '../../test/utils/compile-with-database';

describe('DatabaseModule (integration)', () => {
  let moduleRef: TestingModule;
  let dataSource: DataSource;

  beforeAll(async () => {
    moduleRef = await compileWithDatabase();
    await moduleRef.init();
    dataSource = moduleRef.get(DataSource);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('should connect to the test database', () => {
    expect(dataSource.isInitialized).toBe(true);
    expect(dataSource.options.database).toBe('streamtube_test');
  });

  it('should create only the migrated tables (synchronize is off)', async () => {
    const rows: { table_name: string }[] = await dataSource.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`,
    );
    const entityTables = dataSource.entityMetadatas.map((m) => m.tableName);

    expect(rows.map((r) => r.table_name).sort()).toEqual(
      ['migrations', ...entityTables].sort(),
    );
  });
});

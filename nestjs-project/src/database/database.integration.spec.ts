import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { testEntities } from '../../test/utils/test-entities';
import appConfig from '../config/app.config';
import { DatabaseModule } from './database.module';

describe('DatabaseModule (integration)', () => {
  let moduleRef: TestingModule;
  let dataSource: DataSource;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [appConfig],
        }),
        DatabaseModule,
        TypeOrmModule.forFeature(testEntities),
      ],
    }).compile();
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

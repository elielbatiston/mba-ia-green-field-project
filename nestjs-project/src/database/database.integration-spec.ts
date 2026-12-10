import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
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

  it('should build the schema from migrations (synchronize is off)', async () => {
    expect(dataSource.options.synchronize).toBe(false);
    await expect(dataSource.showMigrations()).resolves.toBe(false);
  });
});

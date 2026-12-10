import { ConfigType } from '@nestjs/config';
import { DataSourceOptions } from 'typeorm';
import databaseConfig from './database.config';
import { migrations } from './migrations';

export function buildTypeOrmOptions(
  config: ConfigType<typeof databaseConfig>,
): DataSourceOptions {
  return {
    type: 'postgres',
    ...config,
    synchronize: false,
    // Generated UUID keys use the built-in gen_random_uuid().
    uuidExtension: 'pgcrypto',
    migrations,
    migrationsTransactionMode: 'all',
  };
}

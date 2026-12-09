import { ConfigType } from '@nestjs/config';
import { DataSourceOptions } from 'typeorm';
import databaseConfig from '../config/database.config';
import { migrations } from './migrations';

export function buildTypeOrmOptions(
  config: ConfigType<typeof databaseConfig>,
): DataSourceOptions {
  return {
    type: 'postgres',
    host: config.host,
    port: config.port,
    username: config.username,
    password: config.password,
    database: config.database,
    synchronize: false,
    migrations,
    migrationsTableName: 'migrations',
    migrationsTransactionMode: 'all',
  };
}

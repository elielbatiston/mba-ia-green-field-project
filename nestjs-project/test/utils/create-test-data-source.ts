import { DataSource, DataSourceOptions } from 'typeorm';
import databaseConfig from '../../src/database/database.config';
import { buildTypeOrmOptions } from '../../src/database/typeorm-options';

/**
 * Builds a DataSource for integration specs. Entities are passed explicitly
 * (globs do not work under ts-jest). The schema comes from migrations —
 * call `dataSource.runMigrations()` after `initialize()`; never synchronize.
 */
export function createTestDataSource(
  entities: DataSourceOptions['entities'] = [],
): DataSource {
  return new DataSource({
    ...buildTypeOrmOptions(databaseConfig()),
    entities,
  });
}

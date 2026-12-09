import { DataSource, EntitySchema } from 'typeorm';
import databaseConfig from '../../src/database/database.config';
import { buildTypeOrmOptions } from '../../src/database/typeorm-options';

type EntityClass = Parameters<typeof DataSource.prototype.getRepository>[0];

/**
 * Builds a DataSource for integration specs. Entities are passed explicitly
 * (globs do not work under ts-jest). The schema comes from migrations —
 * call `dataSource.runMigrations()` after `initialize()`; never synchronize.
 */
export function createTestDataSource(
  entities: (EntityClass | EntitySchema)[] = [],
): DataSource {
  return new DataSource({
    ...buildTypeOrmOptions(databaseConfig()),
    entities: entities as never[],
    synchronize: false,
    migrationsRun: false,
  });
}

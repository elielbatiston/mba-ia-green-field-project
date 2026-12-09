import 'dotenv/config';
import { DataSource } from 'typeorm';
import databaseConfig from '../config/database.config';
import { buildTypeOrmOptions } from './typeorm-options';

/**
 * DataSource used by the TypeORM CLI (migrations) and the seed runner.
 * The Nest app builds its own connection in DatabaseModule.
 */
export default new DataSource({
  ...buildTypeOrmOptions(databaseConfig()),
  entities: [__dirname + '/../**/*.entity{.ts,.js}'],
});

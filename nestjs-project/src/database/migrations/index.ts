import { MigrationInterface } from 'typeorm';
import { CreateUsers1796989312080 } from './1796989312080-CreateUsers';

/**
 * Ordered list of every migration class. New migrations must be appended here
 * (see migrations-index.spec.ts, which fails if a file is missing).
 */
export const migrations: (new () => MigrationInterface)[] = [
  CreateUsers1796989312080,
];

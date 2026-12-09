import { MigrationInterface } from 'typeorm';

/**
 * Ordered list of every migration class. New migrations must be appended here
 * (see migrations-index.spec.ts, which fails if a file is missing).
 */
export const migrations: (new () => MigrationInterface)[] = [];

import { EntityManager } from 'typeorm';

/**
 * A unit of seed data. Seeders MUST be idempotent (upsert or exists-check),
 * since `npm run seed` can be executed any number of times.
 */
export interface Seeder {
  readonly name: string;
  run(manager: EntityManager): Promise<void>;
}

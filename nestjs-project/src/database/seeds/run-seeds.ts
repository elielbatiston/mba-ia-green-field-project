import dataSource from '../data-source';
import { seeders } from './index';
import { SeedRunner } from './seed-runner';

async function main() {
  // Check the guard before opening any connection.
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Seeding is disabled when NODE_ENV=production');
  }

  await dataSource.initialize();
  try {
    await new SeedRunner(dataSource, seeders).run();
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

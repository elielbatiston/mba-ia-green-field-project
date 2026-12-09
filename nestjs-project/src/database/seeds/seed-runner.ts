import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Seeder } from './seeder.interface';

export class SeedRunner {
  private readonly logger = new Logger(SeedRunner.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly seeders: Seeder[],
    private readonly nodeEnv: string = process.env.NODE_ENV ?? 'development',
  ) {}

  async run(): Promise<number> {
    if (this.nodeEnv === 'production') {
      throw new Error('Seeding is disabled when NODE_ENV=production');
    }

    for (const seeder of this.seeders) {
      this.logger.log(`Running seeder: ${seeder.name}`);
      await this.dataSource.transaction((manager) => seeder.run(manager));
    }

    this.logger.log(`${this.seeders.length} seeder(s) ran`);
    return this.seeders.length;
  }
}

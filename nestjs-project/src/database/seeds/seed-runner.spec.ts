import { DataSource, EntityManager } from 'typeorm';
import { SeedRunner } from './seed-runner';
import { Seeder } from './seeder.interface';

describe('SeedRunner', () => {
  const manager = {} as EntityManager;
  let dataSource: DataSource;
  let transaction: jest.Mock;

  const makeSeeder = (
    name: string,
    run: jest.Mock = jest.fn().mockResolvedValue(undefined),
  ): Seeder => ({ name, run });

  beforeEach(() => {
    transaction = jest.fn((cb: (m: EntityManager) => Promise<void>) =>
      cb(manager),
    );
    dataSource = { transaction } as unknown as DataSource;
  });

  it('should run seeders in order, each in its own transaction', async () => {
    const calls: string[] = [];
    const a = makeSeeder(
      'a',
      jest.fn(() => {
        calls.push('a');
        return Promise.resolve();
      }),
    );
    const b = makeSeeder(
      'b',
      jest.fn(() => {
        calls.push('b');
        return Promise.resolve();
      }),
    );

    const count = await new SeedRunner(dataSource, [a, b], 'test').run();

    expect(calls).toEqual(['a', 'b']);
    expect(transaction).toHaveBeenCalledTimes(2);
    expect(count).toBe(2);
  });

  it('should stop at the first failure and rethrow', async () => {
    const failing = makeSeeder(
      'failing',
      jest.fn().mockRejectedValue(new Error('boom')),
    );
    const afterRun = jest.fn();
    const after = makeSeeder('after', afterRun);

    await expect(
      new SeedRunner(dataSource, [failing, after], 'test').run(),
    ).rejects.toThrow('boom');
    expect(afterRun).not.toHaveBeenCalled();
  });

  it('should refuse to run in production without touching the DB', async () => {
    const seeder = makeSeeder('a');

    await expect(
      new SeedRunner(dataSource, [seeder], 'production').run(),
    ).rejects.toThrow('production');
    expect(transaction).not.toHaveBeenCalled();
  });

  it('should be a no-op for an empty list', async () => {
    const count = await new SeedRunner(dataSource, [], 'test').run();

    expect(count).toBe(0);
    expect(transaction).not.toHaveBeenCalled();
  });
});

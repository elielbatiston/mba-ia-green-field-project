import { readdirSync } from 'fs';
import { migrations } from './index';

describe('migrations barrel', () => {
  const timestampOf = (name: string) => /(\d{13})(?:\D.*)?$/.exec(name)?.[1];

  const filesOnDisk = readdirSync(__dirname)
    .filter((f) => /^\d{13}-.+\.ts$/.test(f) && !f.endsWith('.spec.ts'))
    .map((f) => f.slice(0, 13))
    .sort();

  const exported = migrations.map((m) => timestampOf(m.name));

  it('should export every migration file on disk exactly once', () => {
    expect([...exported].sort()).toEqual(filesOnDisk);
  });

  it('should list migrations in ascending timestamp order', () => {
    expect(exported).toEqual([...exported].sort());
  });
});

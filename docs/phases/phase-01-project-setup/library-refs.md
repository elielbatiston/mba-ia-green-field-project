---
libs:
  "@nestjs/config":
    version: "^4.0.4"
    context7_id: "/nestjs/docs.nestjs.com"
    fetched_at: "2026-12-16T07:35:25-03:00"
  "joi":
    version: "^17.13.9"
    context7_id: "/hapijs/joi"
    fetched_at: "2026-12-16T07:35:25-03:00"
  "dotenv":
    version: "^16.6.1"
    context7_id: "/motdotla/dotenv"
    fetched_at: "2026-12-16T07:35:25-03:00"
  "typeorm":
    version: "^0.3.31"
    context7_id: "/typeorm/typeorm"
    fetched_at: "2026-12-16T07:35:25-03:00"
  "@nestjs/typeorm":
    version: "^11.0.3"
    context7_id: "/nestjs/docs.nestjs.com"
    fetched_at: "2026-12-16T07:35:25-03:00"
  "@nestjs/terminus":
    version: "^11.1.1"
    context7_id: "/nestjs/docs.nestjs.com"
    fetched_at: "2026-12-16T07:35:25-03:00"
sources_mtime:
  docs/decisions/technical-decisions-project-setup.md: "2026-12-16 07:32:51.004638172 -0300"
  docs/decisions/technical-decisions-config-system.md: "2026-12-16 07:32:51.003638125 -0300"
---

# Library References

### @nestjs/config

Usage surface (setup/TD-01, config-system/TD-02, TD-05): typed `registerAs` namespaces colocated with their owning module, registered via `ConfigModule.forFeature`, injected with `ConfigType`; `process.env` is read only by `loadEnv()` (Joi), not by `ConfigModule.forRoot({ validationSchema })`.

```typescript
export default registerAs('database', () => ({ host: env.DB_HOST, port: env.DB_PORT }));

@Module({ imports: [ConfigModule.forFeature(databaseConfig)] })
export class DatabaseModule {}

constructor(@Inject(databaseConfig.KEY) private readonly db: ConfigType<typeof databaseConfig>) {}
```

- `databaseConfig.asProvider()` can be passed straight into another module's `forRootAsync()` (e.g. `TypeOrmModule.forRootAsync(databaseConfig.asProvider())`).
- Values registered through `forFeature()` may not be available in constructors when init order is indeterminate; read them in `onModuleInit()` in that case.
- v4 precedence: `ConfigService.get()` resolves the internal (loaded/`registerAs`) config first, then the validated env, then `process.env`. Irrelevant when consumers only use `ConfigType` injection, but matters for any stray `ConfigService.get()`.
- `ConfigType` is a type-only import (`import type { ConfigType } from '@nestjs/config'`).
- Docs note: Context7 has no index for 4.0.4; current (v4-line) docs were served.

### joi

Usage surface (config-system/TD-01): a single synchronous `loadEnv()` validates `process.env` once with a `Joi.object` schema and returns typed, coerced values for Nest, the TypeORM CLI and seeds.

```typescript
const { value, error } = schema.validate(process.env, { abortEarly: false, allowUnknown: true });
if (error) throw new Error(`Invalid env: ${error.message}`);
```

- `validate()` is synchronous and returns `{ value, error, warning }`; `value` is the normalized result (defaults applied, strings cast).
- `abortEarly` defaults to `true` — set `false` to report every bad variable at once.
- `allowUnknown` defaults to `false` — required to be `true` (or `.unknown()` on the object) when validating the whole `process.env`.
- `convert` defaults to `true`: `Joi.number()` turns `'5432'` into `5432`, so the returned `value` (not `process.env`) is the typed source.
- `stripUnknown: true` drops non-schema keys from `value` if only declared vars should flow downstream.
- `any.invalid()` accepts references, e.g. `Joi.string().invalid(Joi.ref('OTHER_KEY'))`, to reject equal values.

### dotenv

Usage surface (config-system/TD-01, TD-04): `loadEnv()` loads `.env` (plus the `.env.test` overlay in tests) before Joi validation; Compose also interpolates `DB_*`.

```typescript
import * as dotenv from 'dotenv';
const result = dotenv.config({ path: ['.env.test', '.env'] });
if (result.error) throw result.error;
```

- `path` accepts `string | string[]`; files are parsed in order and combined.
- Without `override`, the first value set wins — including values already present in `process.env` (e.g. injected by Compose). With `override: true`, the last value wins.
- So for an overlay, either list the overlay first (default) or list it last with `override: true`.
- `processEnv: obj` writes into a custom object instead of `process.env` — useful to keep `loadEnv()` pure in unit tests.
- Returns `{ parsed }` or `{ error }`; a missing file surfaces as `error`, it does not throw.

### typeorm

Usage surface (setup/TD-02, TD-04, TD-06): a standalone `DataSource` file for the CLI, migrations-only schema (no `synchronize` anywhere), `migrationsRun: true` on app boot, separate `streamtube_test` DB built from migrations, default `public` schema.

```typescript
export default new DataSource({
  synchronize: false,
  migrations: [__dirname + '/migrations/**/*{.js,.ts}'],
  migrationsRun: false,
  migrationsTableName: 'migrations',
  migrationsTransactionMode: 'all',
});
```

- CLI: `typeorm migration:generate -d <path/to/datasource> <path>/<name>` and `typeorm migration:run -d <path/to/datasource>` (with npm scripts, pass args after `--`).
- `migration:run` via plain `typeorm` needs a compiled `.js` DataSource; for `.ts` use the ts-node wrapper (`typeorm-ts-node-commonjs` for this CommonJS project, not the `-esm` variant shown in docs).
- Glob `{.js,.ts}` lets the same config work from `src` (ts-node) and `dist`.
- `synchronize` must be `false` for migrations to work.
- Programmatic: `await dataSource.initialize()` then `await dataSource.runMigrations()` (useful for the test DB setup).
- `migrationsTransactionMode`: `'all'` (default, one transaction), `'each'`, or `'none'`.

### @nestjs/typeorm

Usage surface (setup/TD-01, TD-02): `TypeOrmModule.forRootAsync` fed by the `database` config namespace, `migrationsRun: true`, entities registered per module with `forFeature`, `DataSource` injected for transactions.

```typescript
TypeOrmModule.forRootAsync(databaseConfig.asProvider()); // or useFactory + inject: [databaseConfig.KEY]

async createMany(users: User[]) {
  await this.dataSource.transaction(async (manager) => {
    await manager.save(users[0]);
    await manager.save(users[1]);
  });
}
```

- `autoLoadEntities: true` adds entities registered via `TypeOrmModule.forFeature([...])`; entities reachable only through relations are not included.
- `forRootAsync` accepts `useFactory`/`useClass`/`useExisting` plus optional `dataSourceFactory(options) => Promise<DataSource>`.
- Manual `QueryRunner` transactions must always `release()` in `finally`.
- Docs note: `/nestjs/typeorm` returned no matching docs on two attempts; content taken from the NestJS docs (`content/data/typeorm.md`, current, not version-pinned).

### @nestjs/terminus

Usage surface (setup/TD-07): `GET /health` via `TerminusModule`, `HealthCheckService` and `TypeOrmHealthIndicator.pingCheck`.

```typescript
@Get()
@HealthCheck()
check() {
  return this.health.check([() => this.db.pingCheck('database', { timeout: 1000 })]);
}
```

- Import `TerminusModule` in a dedicated `HealthModule`; inject `HealthCheckService` and `TypeOrmHealthIndicator`.
- `pingCheck` runs `SELECT 1` on the current DI DataSource; pass `{ connection }` for a non-default DataSource.
- **Version discrepancy:** current NestJS docs show `pingCheck('database').withTimeout('1s')`. That API does not exist in installed 11.1.1 — use the options object `{ timeout: <ms> }` (default 1000 ms), as in the 11.1.1 typings.
- Docs note: no dedicated Context7 entry for `@nestjs/terminus`; content from NestJS docs `content/reliability/terminus.md` (current), cross-checked against installed 11.1.1 typings.

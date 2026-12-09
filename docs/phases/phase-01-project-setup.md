# Phase 01 — Project Setup

## Objective

Give `nestjs-project` validated configuration, a PostgreSQL connection through TypeORM, migration and seed tooling, an isolated test database, and a health check, all running inside the existing Docker Compose environment.

**Baseline (already delivered, not re-planned):** monorepo layout (`nestjs-project/`, `docs/`), NestJS 11 project initialized, `nestjs-project/compose.yml` with `nestjs-api`, `db` (PostgreSQL 17) and `mailpit`, and the AI-coding foundation (`CLAUDE.md` files, `.claude/rules`, `.claude/skills`, Context7 and Postgres MCPs).

**Configuration refactor (SI-01.8 – SI-01.12):** SI-01.1 – SI-01.7 are delivered. SI-01.8 onward refactor the configuration layer according to `docs/decisions/technical-decisions-phase-01-refec-config-system.md`. After this work, a single validated, typed loader is the only code that reads `process.env`. The Nest app, the TypeORM CLI and the seed runner all use it. Each namespace lives in its owning module, and Compose interpolates the database credentials instead of hardcoding them. Where these SIs conflict with an action in SI-01.1, SI-01.4 or SI-01.5, the refactor SI wins. Example: the Joi schema no longer goes in `ConfigModule.forRoot({ validationSchema })`.

---

## Step Implementations

### SI-01.1 — Environment configuration

**Description:** Load and validate environment variables at startup with `@nestjs/config` and Joi, and expose them as typed config namespaces.

**Technical actions:**
- Install `@nestjs/config@^4.0.0`, `joi@^17.13.0`, `dotenv@^16.4.0` (NestJS 11 compatible).
- Create `src/config/env.validation.ts` with a Joi schema: `NODE_ENV` (`development|test|production`, default `development`), `PORT` (port, default 3000), `DB_HOST` (required hostname), `DB_PORT` (port, default 5432), `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE` (required strings).
- Create `src/config/app.config.ts` (`registerAs('app')`: nodeEnv, port) and `src/config/database.config.ts` (`registerAs('database')`: host, port, username, password, database), consumed through `ConfigType<typeof …>`.
- Register `ConfigModule.forRoot({ isGlobal: true, cache: true, load: [appConfig, databaseConfig], validationSchema, validationOptions: { abortEarly: false } })` in `AppModule`; make `main.ts` read the port from `appConfig` instead of `process.env.PORT`.
- Create the committed `nestjs-project/.env.example` with Compose-network values (`DB_HOST=db`, `DB_PORT=5432`, `DB_USERNAME=streamtube`, `DB_PASSWORD=streamtube`, `DB_DATABASE=streamtube`, `PORT=3000`, `NODE_ENV=development`); `.env` stays gitignored.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/config/env.validation.spec.ts | Unit | valid env passes and defaults apply; missing required vars, invalid port and unknown NODE_ENV rejected with all errors reported |

**Dependencies:** None

**Acceptance criteria:**
- With `.env` copied from `.env.example`, `npm run start:dev` boots and `GET /` returns 200
- Starting the app without `DB_HOST` exits non-zero with a validation error naming `DB_HOST`, before any connection attempt
- Starting the app with `PORT` and `DB_PORT` unset uses 3000 and 5432
- Starting the app with `DB_PORT=abc` exits non-zero with a validation error naming `DB_PORT`

---

### SI-01.2 — Test database and Jest setup

**Description:** Provide an isolated `streamtube_test` database and make Jest load test env vars and discover integration specs.

**Technical actions:**
- Create `nestjs-project/docker/postgres/init/01-create-test-database.sql`, which idempotently creates `streamtube_test` owned by `streamtube` (`SELECT 'CREATE DATABASE …' WHERE NOT EXISTS (…) \gexec`), and mount `./docker/postgres/init` read-only at `/docker-entrypoint-initdb.d` on the `db` service in `compose.yml`.
- Create the committed `nestjs-project/.env.test` with `NODE_ENV=test` and `DB_DATABASE=streamtube_test` only (no secrets).
- Create `test/setup-env.ts`, which loads `.env.test` and then `.env` with dotenv (no override), so test values win and the remaining vars come from `.env`.
- Update the Jest config in `package.json`: `testRegex: '.*\\.(spec|integration-spec)\\.ts$'`, `setupFiles: ['<rootDir>/../test/setup-env.ts']`. Add the same `setupFiles` to `test/jest-e2e.json`, and append `--runInBand` to the `test:e2e` script.

**Dependencies:** SI-01.1

**Acceptance criteria:**
- After `docker compose down -v && docker compose up -d`, `docker compose exec db psql -U streamtube -lqt` lists both `streamtube` and `streamtube_test`
- Re-running the init script against a DB that already exists completes without error
- `npm test` discovers and runs `*.integration-spec.ts` files alongside `*.spec.ts`
- Inside any Jest run (unit, integration, e2e), `process.env.DB_DATABASE` is `streamtube_test` and `DB_HOST` is `db`

---

### SI-01.3 — TypeORM connection

**Description:** Connect the Nest app to PostgreSQL through TypeORM with synchronize disabled, and run pending migrations on boot.

**Technical actions:**
- Install `typeorm@^0.3.28`, `@nestjs/typeorm@^11.0.0` (peer `typeorm ^0.3`), `pg@^8.13.0`.
- Create the migrations barrel `src/database/migrations/index.ts`, exporting an ordered `migrations` array of migration classes (empty in this phase).
- Create `src/database/typeorm-options.ts` with a function that turns a `database` config into base `DataSourceOptions`: `type: 'postgres'`, connection fields, `synchronize: false`, `migrations` from the barrel, `migrationsTableName: 'migrations'`, `migrationsTransactionMode: 'all'`, default `public` schema (no `schema` option).
- Create `src/database/database.module.ts` with `TypeOrmModule.forRootAsync({ inject: [databaseConfig.KEY], useFactory })`, spreading the base options plus `autoLoadEntities: true` and `migrationsRun: true`.
- Import `DatabaseModule` into `AppModule`.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/database/database.integration-spec.ts | Integration | module compiles and connects to `streamtube_test`; boot creates the `migrations` table; no other tables created (synchronize off) |

**Dependencies:** SI-01.1, SI-01.2

**Acceptance criteria:**
- Starting the app with `DB_HOST=db` logs a successful TypeORM connection and the app accepts requests
- After the first boot against an empty database, the `public` schema contains only the `migrations` table
- Restarting the app against an already-migrated database succeeds without re-executing migrations
- Starting the app while `db` is stopped keeps retrying the connection and then exits non-zero; it doesn't silently serve requests

---

### SI-01.4 — Migration CLI tooling

**Description:** Expose TypeORM CLI commands through npm scripts and keep the migrations barrel consistent with the files on disk.

**Technical actions:**
- Create `src/database/data-source.ts` for the CLI: it imports `dotenv/config`, builds the base options from `databaseConfig()`, adds an entity glob `src/**/*.entity.ts` (needed by `migration:generate`), and default-exports a `DataSource`.
- Add npm scripts: `typeorm` (`typeorm-ts-node-commonjs`), `migration:generate` and `migration:run`/`migration:revert`/`migration:show` (all with `-d src/database/data-source.ts`), and `migration:create`. Generate and create take the target path after `--` (e.g., `npm run migration:create -- src/database/migrations/AddX`).
- Create `src/database/migrations/migrations-index.spec.ts`, which compares the `<timestamp>-<Name>.ts` files in the folder with the barrel's exports (no missing, no duplicates, ascending timestamps).
- Create `test/utils/create-test-data-source.ts`, which builds a `DataSource` from `process.env` with an explicit `entities` array parameter, migrations from the barrel, `synchronize: false` and `migrationsRun: false`, for integration specs to call `runMigrations()`.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/database/migrations/migrations-index.spec.ts | Unit | every migration file on disk is exported by the barrel exactly once, in timestamp order |

**Dependencies:** SI-01.3

**Acceptance criteria:**
- `npm run migration:show` exits 0 against the dev database and lists no migrations
- `npm run migration:run` on a fresh database exits 0 and reports that no migrations are pending
- `npm run migration:create -- src/database/migrations/Example` creates `src/database/migrations/<timestamp>-Example.ts`
- A migration file that exists on disk but isn't exported from the barrel makes `npm test` fail

---

### SI-01.5 — Seed runner

**Description:** Provide a dependency-free seed mechanism that runs ordered, idempotent seeders, each in its own transaction.

**Technical actions:**
- Create `src/database/seeds/seeder.interface.ts`, defining `Seeder` (`name: string`, `run(manager: EntityManager): Promise<void>`), and document that seeders must be idempotent (upsert or exists-check).
- Create `src/database/seeds/index.ts`, exporting an ordered `seeders` array (empty in this phase).
- Implement `SeedRunner` in `src/database/seeds/seed-runner.ts`. It throws without touching the DB when `NODE_ENV=production`, runs seeders in array order with each inside `dataSource.transaction()`, logs each seeder name, stops at the first failure and rethrows.
- Create the entrypoint `src/database/seeds/run-seeds.ts`. It initializes the CLI `DataSource` from SI-01.4, runs `SeedRunner`, always destroys the DataSource, and sets `process.exitCode = 1` on error. Add the npm script `seed` (`ts-node -r tsconfig-paths/register src/database/seeds/run-seeds.ts`).

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/database/seeds/seed-runner.spec.ts | Unit | execution order; stop on first failure; production guard; empty list is a no-op |
| src/database/seeds/seed-runner.integration-spec.ts | Integration | a failing seeder's writes are rolled back while earlier seeders' writes persist (probe table on `streamtube_test`, dropped in `afterAll`) |

**Dependencies:** SI-01.4

**Acceptance criteria:**
- `npm run seed` with no registered seeders exits 0 and reports that 0 seeders ran
- `NODE_ENV=production npm run seed` exits 1 without opening any write transaction
- A seeder that throws makes `npm run seed` exit 1; its partial changes aren't persisted, and changes from seeders that ran before it remain

---

### SI-01.6 — Health check endpoint

**Description:** Expose `GET /health`, which reports API liveness and database reachability.

**Technical actions:**
- Install `@nestjs/terminus@^11.0.0` (NestJS 11 compatible).
- Create `src/health/health.module.ts` (imports `TerminusModule`) and `src/health/health.controller.ts`, with `GET /health` decorated with `@HealthCheck()` and calling `HealthCheckService.check()` with `TypeOrmHealthIndicator.pingCheck('database', { timeout: 1000 })`.
- Import `HealthModule` into `AppModule`.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| test/health.e2e-spec.ts | E2E | 200 with database up; 503 with database down (DataSource destroyed in the last describe) |

**Dependencies:** SI-01.3

**Acceptance criteria:**
- `GET /health` with the database reachable returns 200 with `{ status: "ok", info: { database: { status: "up" } } }`
- `GET /health` while the database connection is unavailable returns 503 with `status: "error"` and `database.status: "down"`
- `GET /health` needs no authentication

---

### SI-01.7 — Documentation and testing-guide alignment

**Description:** Update the agent-facing docs so they match the new database, test and tooling setup.

**Technical actions:**
- Update `.claude/skills/testing-guide-nestjs-project` (`references/external-systems.md`, `artifacts/modules.md`, `references/gotchas.md` and any other file showing `synchronize: true`) so test DataSources use `test/utils/create-test-data-source.ts` + `runMigrations()` on `streamtube_test`.
- Update `nestjs-project/CLAUDE.md`: "Jest Configuration" (`test/setup-env.ts` + `.env.test` instead of `dotenv/config`), services list (`mailpit`, `streamtube_test`), first-time setup (`cp .env.example .env`, `docker compose down -v` when the init script is new), and a "Database" section (migration workflow: generate → add to barrel → run; `npm run seed`).
- Add `curl http://localhost:3000/health` (expect 200) to the environment-verification commands in `nestjs-project/CLAUDE.md`.

**Dependencies:** SI-01.2, SI-01.4, SI-01.5, SI-01.6

**Acceptance criteria:**
- `grep -rn "synchronize: true" .claude/skills/testing-guide-nestjs-project` returns no matches (remaining mentions elsewhere in `.claude/` are explicit "never use" warnings)
- Following `nestjs-project/CLAUDE.md` from a clean clone (copy env, `docker compose up -d`, `npm install`, `npm test -- --runInBand`, `npm run test:e2e`) gets every suite passing with no undocumented step

---

### SI-01.8 — Single validated environment loader

**Description:** Create the one module that reads `process.env`. It validates the environment once against a schema composed from per-module fragments and returns a typed, read-only object.

**Technical actions:**
- Create the schema fragments next to their owners, following the naming rule "prefix = namespace" (platform names `NODE_ENV` and `PORT` stay unprefixed). `src/config/app.env.ts` exports the `app` Joi fragment (`NODE_ENV` `development|test|production`, default `development`; `PORT` port, default 3000) and its `AppEnv` type. `src/database/database.env.ts` exports the `DB_*` fragment (`DB_HOST` required hostname, `DB_PORT` port default 5432, `DB_USERNAME`/`DB_PASSWORD`/`DB_DATABASE` required strings) and its `DatabaseEnv` type. The fragments import nothing from `src/config/env.ts`, which avoids an import cycle with the namespace factories.
- Create `src/config/env.ts`. It composes the fragments into one `Joi.object().keys(...)` schema, typed `Joi.ObjectSchema<Env>` where `Env = AppEnv & DatabaseEnv`. It exports `loadEnv(source = process.env)`, which validates `source` with `{ abortEarly: false, convert: true, allowUnknown: true, stripUnknown: true }`. On failure it throws one `Error` that lists every failing key. On success it returns the coerced value, deep-frozen. Numbers arrive as numbers, and only declared keys are kept.
- In the same module, export `getEnv()`. On its first call it loads `nestjs-project/.env` with dotenv `config()` (no override, so values already set by Compose or by `test/setup-env.ts` win). It then calls `loadEnv()` and memoizes the result. Every later call returns the same object.
- Delete `src/config/env.validation.ts` and `src/config/env.validation.spec.ts`, which the composed schema and its spec replace.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/config/env.spec.ts | Unit | valid source returns numeric `PORT`/`DB_PORT` and applies defaults; missing `DB_HOST`, `DB_PORT=abc` and unknown `NODE_ENV` all reported in one error; unrelated keys (e.g. `PATH`) are stripped; result is frozen; `getEnv()` returns the same instance on repeated calls |

**Dependencies:** None

**Acceptance criteria:**
- `loadEnv()` with a source that is missing `DB_HOST` and has `DB_PORT=abc` throws one error that names both `DB_HOST` and `DB_PORT`
- `loadEnv()` with `PORT` and `DB_PORT` unset returns `PORT === 3000` and `DB_PORT === 5432` as numbers, not strings
- The object returned by `loadEnv()` contains only the declared variables and rejects writes

---

### SI-01.9 — Namespaces mapped from the validated env and colocated with their modules

**Description:** Make the `registerAs` factories map from `getEnv()` without re-parsing or re-defaulting. Move the `database` namespace into `DatabaseModule`, so `ConfigModule` no longer loads `.env` or validates on its own.

**Technical actions:**
- Rewrite `src/config/app.config.ts` (`registerAs('app')`: `nodeEnv`, `port`) to map from `getEnv()`, with no `process.env`, `Number(...)`, `as string` or `??` defaults.
- Move `src/config/database.config.ts` to `src/database/database.config.ts` (`registerAs('database')`: host, port, username, password, database), mapped from `getEnv()` the same way. Update every import: `database.module.ts`, `data-source.ts`, `test/utils/create-test-data-source.ts` and `database.integration-spec.ts`.
- Change `ConfigModule.forRoot` in `AppModule` to `{ isGlobal: true, cache: true, ignoreEnvFile: true, load: [appConfig] }`, removing `validationSchema` and `validationOptions`. The factory's call to `getEnv()` now does the validation, and `getEnv()` is the only code that reads `.env`.
- In `DatabaseModule`, add `ConfigModule.forFeature(databaseConfig)` to `imports` and to the `TypeOrmModule.forRootAsync` `imports`, so the module registers its own namespace and `databaseConfig.KEY` resolves through `ConfigType<typeof databaseConfig>`. `main.ts` keeps reading the port via `appConfig.KEY` + `ConfigType`.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/database/database.integration-spec.ts | Integration | (updated) `DatabaseModule` compiles when `AppModule`'s `ConfigModule` loads only `appConfig`, so `databaseConfig.KEY` comes from `forFeature`; it still connects to `streamtube_test` and only the `migrations` table exists |

**Dependencies:** SI-01.8

**Acceptance criteria:**
- With `.env` copied from `.env.example`, `npm run start:dev` boots and `GET /health` returns 200
- Starting the app without `DB_HOST` exits non-zero with one validation error naming `DB_HOST`, before any connection attempt
- Starting the app with `DB_PORT=abc` and `NODE_ENV=staging` exits non-zero with one error that names both variables
- Starting the app with `PORT` unset listens on 3000

---

### SI-01.10 — TypeORM CLI and seed runner on the validated config

**Description:** Make the CLI `DataSource`, the seed entrypoint and `SeedRunner` get their values from the namespace factories, so the TypeORM CLI and `npm run seed` fail fast with the same validation as the app.

**Technical actions:**
- In `src/database/data-source.ts`, remove `import 'dotenv/config'` and build the options from `databaseConfig()` (from `src/database/database.config.ts`). Validation now runs through `getEnv()` when the module is imported, before the `DataSource` is constructed. The default export stays synchronous.
- In `src/database/seeds/run-seeds.ts`, replace `process.env.NODE_ENV` with `appConfig().nodeEnv` for the production guard, and pass that value to `SeedRunner`.
- In `src/database/seeds/seed-runner.ts`, make the `nodeEnv` constructor parameter required and remove its `process.env.NODE_ENV ?? 'development'` default.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/database/seeds/seed-runner.spec.ts | Unit | (updated) every case passes `nodeEnv` explicitly; production guard still throws before any transaction |

**Dependencies:** SI-01.9

**Acceptance criteria:**
- `npm run migration:show` with `DB_HOST` removed from the environment exits non-zero with a validation error naming `DB_HOST`, without opening a connection
- `npm run migration:show` and `npm run seed` with a valid `.env` exit 0, as before
- `NODE_ENV=production npm run seed` exits 1 without opening any write transaction
- `NODE_ENV=staging npm run seed` exits 1 with a validation error naming `NODE_ENV`

---

### SI-01.11 — `.env` layout and Compose interpolation

**Description:** Make `.env.example` the commented index of every variable, grouped by namespace, and have Compose take the Postgres credentials from `.env` instead of hardcoding them.

**Technical actions:**
- Rewrite `nestjs-project/.env.example` grouped by namespace. Each block starts with a comment that names the namespace and its owning file: `# app — src/config/app.env.ts` with `NODE_ENV`, `PORT`, and `# database — src/database/database.env.ts` with `DB_*`. Mark required vs. defaulted variables. Values stay unchanged (`DB_HOST=db`).
- In `compose.yml`, set the `db` service `environment` to `POSTGRES_USER=${DB_USERNAME:?set DB_USERNAME in .env}`, `POSTGRES_PASSWORD=${DB_PASSWORD:?…}` and `POSTGRES_DB=${DB_DATABASE:?…}`. Compose interpolates these from `nestjs-project/.env` and refuses to start when one is missing.
- Change the `db` healthcheck to `pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}`. The `$$` escape makes the container's shell expand the variables, so the user name is no longer hardcoded.
- Keep `.env.test` as an overlay containing only `NODE_ENV=test` and `DB_DATABASE=streamtube_test`. Leave `docker/postgres/init/01-create-test-database.sql` unchanged: it still hardcodes the `streamtube` owner and the `streamtube_test` name, and that duplication is out of scope for this refactor.

**Dependencies:** SI-01.8

**Acceptance criteria:**
- `docker compose config` with `.env` copied from `.env.example` shows `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB` equal to the `DB_USERNAME`, `DB_PASSWORD` and `DB_DATABASE` values in `.env`
- `docker compose config` with `DB_PASSWORD` removed from `.env` fails with an error naming `DB_PASSWORD`
- After `docker compose down -v && docker compose up -d`, the `db` service reaches `healthy`, and the app connects with the credentials from `.env`
- Every variable declared in `src/config/app.env.ts` and `src/database/database.env.ts` appears in `.env.example` under its namespace block

---

### SI-01.12 — Enforce the access rule and document the convention

**Description:** Make "only the loader reads `process.env`" a lint invariant. Document the configuration conventions for future namespaces (Phase 02 `mail`, `jwt`, throttling).

**Technical actions:**
- In `eslint.config.mjs`, add `no-restricted-properties` at `error` level for `{ object: 'process', property: 'env' }`. The message points to `getEnv()` and the namespace `ConfigType` injection. Add a later flat-config object with `files: ['src/config/env.ts']` that turns the rule off. `test/setup-env.ts` needs no exception, because it only calls dotenv.
- Update `nestjs-project/CLAUDE.md` with a "Configuration" section covering these rules:
  - only `src/config/env.ts` reads `process.env`;
  - consumers inject `@Inject(x.KEY) config: ConfigType<typeof x>`, and CLI scripts call the namespace factory;
  - variables follow "prefix = namespace", with `NODE_ENV` and `PORT` unprefixed;
  - adding a namespace takes four steps: create `<module>/<name>.env.ts` (Joi fragment + type), add it to the composed schema in `src/config/env.ts`, create `<module>/<name>.config.ts` with `registerAs` mapping from `getEnv()`, then add `ConfigModule.forFeature()` to the owning module and a block to `.env.example`.
- In the same file, update the "Jest Configuration" and setup notes. `test/setup-env.ts` still pre-populates `process.env` from `.env.test` then `.env`, and `getEnv()` then validates that merged environment. Compose credentials now come from `.env`.

**Dependencies:** SI-01.9, SI-01.10, SI-01.11

**Acceptance criteria:**
- `npm run lint` passes on the refactored codebase, and `grep -rn "process.env" src test` matches only `src/config/env.ts` and comments
- Adding a `process.env.FOO` read to any file under `src/` or `test/` other than `src/config/env.ts` makes `npm run lint` fail with a `no-restricted-properties` error
- Following `nestjs-project/CLAUDE.md` from a clean clone (`cp .env.example .env`, `docker compose up -d`, `npm install`, `npm test -- --runInBand`, `npm run test:e2e`) gets every suite passing with no undocumented step

---

## Technical Specifications

### API Contracts

#### GET /health (SI-01.6)

**Request headers:** none required

**Response 200:**
- status: `"ok"`
- info: `{ database: { status: "up" } }`
- error: `{}`
- details: `{ database: { status: "up" } }`

**Error responses:**
- 503 (Terminus standard body, not the domain error format): `status: "error"`, `error.database.status: "down"`, when the DB ping fails or exceeds 1000 ms

_Error response format for domain errors is defined in Phase 02 (TD-07, Domain Exception Filter); Phase 01 introduces no domain errors._

### Authorization Matrix

| Endpoint | Public | Authenticated | Role |
|----------|--------|---------------|------|
| GET /health | ✓ | | |

---

## Dependency Map

```
SI-01.1 (no deps)
└── SI-01.2
    └── SI-01.3
        ├── SI-01.4
        │   └── SI-01.5
        └── SI-01.6
SI-01.7 (after SI-01.2, SI-01.4, SI-01.5, SI-01.6)

Configuration refactor (builds on SI-01.1 – SI-01.7, all delivered):

SI-01.8 (no deps)
├── SI-01.9
│   └── SI-01.10
└── SI-01.11
SI-01.12 (after SI-01.9, SI-01.10, SI-01.11)
```

## Deliverables

- [ ] App fails fast on invalid/missing env vars; `.env.example` committed
- [ ] `streamtube_test` database provisioned by the Postgres init script
- [ ] App connects to PostgreSQL via TypeORM with `synchronize: false` and runs migrations on boot
- [ ] `migration:generate|create|run|revert|show` npm scripts work inside the container
- [ ] `npm run seed` runs ordered, transactional seeders
- [ ] `GET /health` reports database status
- [ ] Testing guide and `nestjs-project/CLAUDE.md` reflect migrations-based tests on `streamtube_test`
- [ ] `src/config/env.ts` is the only reader of `process.env`; the Nest app, TypeORM CLI and seed runner share one validated, typed env
- [ ] `database` namespace and its Joi fragment live in `src/database/`; `app` stays in `src/config/`
- [ ] `.env.example` lists every variable grouped by namespace; Compose `db` credentials and healthcheck interpolate from `.env`
- [ ] ESLint `no-restricted-properties` forbids `process.env` outside the loader; `nestjs-project/CLAUDE.md` documents the config conventions
- [ ] All SI tests pass (`docker compose exec nestjs-api npm test -- --runInBand`)
- [ ] E2E tests pass (`docker compose exec nestjs-api npm run test:e2e`)
- [ ] Type/compilation check passes (`docker compose exec nestjs-api npx tsc --noEmit`)
- [ ] Lint passes (`docker compose exec nestjs-api npm run lint`)
- [ ] Project builds successfully (`docker compose exec nestjs-api npm run build`)

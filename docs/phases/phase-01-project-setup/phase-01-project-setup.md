---
kind: phase
name: phase-01-project-setup
test_specs_aware: true
sources_mtime:
  docs/phases/phase-01-project-setup/context.md: "2026-12-16 07:37:57.668132523 -0300"
  docs/phases/phase-01-project-setup/library-refs.md: "2026-12-16 07:36:25.667679663 -0300"
  docs/decisions/technical-decisions-project-setup.md: "2026-12-16 07:32:51.004638172 -0300"
  docs/decisions/technical-decisions-config-system.md: "2026-12-16 07:32:51.003638125 -0300"
---

# Phase 01 — Configuração Base do Projeto

## Objective

Deliver a functional local development environment with all services via Docker Compose and a configured PostgreSQL database (schema, migrations and seeds, no tables yet) for the initialized `nestjs-project` backend in the monorepo, with validated typed configuration, an isolated test database and a health check.

---

## Step Implementations

### SI-01.1 — Environment configuration

**Description:** Load and validate environment variables at startup with `@nestjs/config` and Joi, and expose them as typed config namespaces.

**Technical actions:**

1. Install `@nestjs/config@^4.0.0`, `joi@^17.13.0`, `dotenv@^16.4.0` (NestJS 11 compatible) (per `project-setup/TD-01`)
2. Create `src/config/env.validation.ts` with a Joi schema: `NODE_ENV` (`development|test|production`, default `development`), `PORT` (port, default 3000), `DB_HOST` (required hostname), `DB_PORT` (port, default 5432), `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE` (required strings) (per `project-setup/TD-01`)
3. Create `src/config/app.config.ts` (`registerAs('app')`: nodeEnv, port) and `src/config/database.config.ts` (`registerAs('database')`: host, port, username, password, database), consumed through `ConfigType<typeof …>` (per `project-setup/TD-01`)
4. Register `ConfigModule.forRoot({ isGlobal: true, cache: true, load: [appConfig, databaseConfig], validationSchema, validationOptions: { abortEarly: false } })` in `AppModule`; make `main.ts` read the port from `appConfig` instead of `process.env.PORT` (per `project-setup/TD-01`)
5. Create the committed `nestjs-project/.env.example` with Compose-network values (`DB_HOST=db`, `DB_PORT=5432`, `DB_USERNAME=streamtube`, `DB_PASSWORD=streamtube`, `DB_DATABASE=streamtube`, `PORT=3000`, `NODE_ENV=development`); `.env` stays gitignored (per `project-setup/TD-01`)

**Tests:**

| Artifact | Layer | Test file |
|----------|-------|-----------|
| `src/config/env.validation.ts` (Joi schema) | Unit: valid env passes and defaults apply; missing required vars, invalid port and unknown NODE_ENV rejected with all errors reported | `src/config/env.validation.spec.ts` |

**Dependencies:** none

**Acceptance criteria:**

- With `.env` copied from `.env.example`, `npm run start:dev` boots and `GET /` returns 200
- Starting the app without `DB_HOST` exits non-zero with a validation error naming `DB_HOST`, before any connection attempt
- Starting the app with `PORT` and `DB_PORT` unset uses 3000 and 5432
- Starting the app with `DB_PORT=abc` exits non-zero with a validation error naming `DB_PORT`

---

### SI-01.2 — Test database and Jest setup

**Description:** Provide an isolated `streamtube_test` database and make Jest load test env vars and discover integration specs.

**Technical actions:**

1. Create `nestjs-project/docker/postgres/init/01-create-test-database.sql`, which idempotently creates `streamtube_test` owned by `streamtube` (`SELECT 'CREATE DATABASE …' WHERE NOT EXISTS (…) \gexec`), and mount `./docker/postgres/init` read-only at `/docker-entrypoint-initdb.d` on the `db` service in `compose.yml` (per `project-setup/TD-04`)
2. Create the committed `nestjs-project/.env.test` with `NODE_ENV=test` and `DB_DATABASE=streamtube_test` only (no secrets) (per `project-setup/TD-04`)
3. Create `test/setup-env.ts`, which loads `.env.test` and then `.env` with dotenv (no override), so test values win and the remaining vars come from `.env` (per `project-setup/TD-04`)
4. Update the Jest config in `package.json`: `testRegex: '.*\\.spec\\.ts$'`, `setupFiles: ['<rootDir>/../test/setup-env.ts']`; add the same `setupFiles` to `test/jest-e2e.json`, and append `--runInBand` to the `test:e2e` script (per `project-setup/TD-04`)

**Tests:** _(empty — test infrastructure; verified by its ACs and by every later integration/e2e run)_

**Dependencies:** SI-01.1 — the test env overlay layers on top of the validated env and `.env` from SI-01.1

**Acceptance criteria:**

- After `docker compose down -v && docker compose up -d`, `docker compose exec db psql -U streamtube -lqt` lists both `streamtube` and `streamtube_test`
- Re-running the init script against a DB that already exists completes without error
- `npm test` discovers and runs `*.integration.spec.ts` files alongside `*.spec.ts`
- Inside any Jest run (unit, integration, e2e), `process.env.DB_DATABASE` is `streamtube_test` and `DB_HOST` is `db`

---

### SI-01.3 — TypeORM connection

**Description:** Connect the Nest app to PostgreSQL through TypeORM with synchronize disabled, and run pending migrations on boot.

**Technical actions:**

1. Install `typeorm@^0.3.28`, `@nestjs/typeorm@^11.0.0` (peer `typeorm ^0.3`), `pg@^8.13.0` (per `project-setup/TD-02`)
2. Create the migrations barrel `src/database/migrations/index.ts`, exporting an ordered `migrations` array of migration classes (empty in this phase) (per `project-setup/TD-02`)
3. Create `src/database/typeorm-options.ts` with a function that turns a `database` config into base `DataSourceOptions`: `type: 'postgres'`, connection fields, `synchronize: false`, `migrations` from the barrel, `migrationsTableName: 'migrations'`, `migrationsTransactionMode: 'all'`, default `public` schema (no `schema` option) (per `project-setup/TD-02`, `project-setup/TD-06`)
4. Create `src/database/database.module.ts` with `TypeOrmModule.forRootAsync({ inject: [databaseConfig.KEY], useFactory })`, spreading the base options plus `autoLoadEntities: true` and `migrationsRun: true` (per `project-setup/TD-02`)
5. Import `DatabaseModule` into `AppModule`

**Tests:**

| Artifact | Layer | Test file |
|----------|-------|-----------|
| `DatabaseModule` | Integration: module compiles and connects to `streamtube_test`; boot creates the `migrations` table; no other tables created (synchronize off) | `src/database/database.integration.spec.ts` |

**Dependencies:** SI-01.1 — consumes the `database` config namespace, SI-01.2 — the integration spec runs against `streamtube_test`

**Acceptance criteria:**

- Starting the app with `DB_HOST=db` logs a successful TypeORM connection and the app accepts requests
- After the first boot against an empty database, the `public` schema contains only the `migrations` table
- Restarting the app against an already-migrated database succeeds without re-executing migrations
- Starting the app while `db` is stopped keeps retrying the connection and then exits non-zero; it doesn't silently serve requests

---

### SI-01.4 — Migration CLI tooling

**Description:** Expose TypeORM CLI commands through npm scripts and keep the migrations barrel consistent with the files on disk.

**Technical actions:**

1. Create `src/database/data-source.ts` for the CLI: it imports `dotenv/config`, builds the base options from `databaseConfig()`, adds an entity glob `src/**/*.entity.ts` (needed by `migration:generate`), and default-exports a `DataSource` (per `project-setup/TD-02`)
2. Add npm scripts: `typeorm` (`typeorm-ts-node-commonjs`), `migration:generate` and `migration:run`/`migration:revert`/`migration:show` (all with `-d src/database/data-source.ts`), and `migration:create`; generate and create take the target path after `--` (e.g., `npm run migration:create -- src/database/migrations/AddX`) (per `project-setup/TD-02`)
3. Create `src/database/migrations/migrations-index.spec.ts`, which compares the `<timestamp>-<Name>.ts` files in the folder with the barrel's exports (no missing, no duplicates, ascending timestamps) (per `project-setup/TD-02`)
4. Create `test/utils/create-test-data-source.ts`, which builds a `DataSource` from `process.env` with an explicit `entities` array parameter, migrations from the barrel, `synchronize: false` and `migrationsRun: false`, for integration specs to call `runMigrations()` (per `project-setup/TD-04`)

**Tests:**

| Artifact | Layer | Test file |
|----------|-------|-----------|
| `migrations` barrel (`src/database/migrations/index.ts`) | Unit: every migration file on disk is exported by the barrel exactly once, in timestamp order | `src/database/migrations/migrations-index.spec.ts` |

**Dependencies:** SI-01.3 — reuses the base options builder and the migrations barrel

**Acceptance criteria:**

- `npm run migration:show` exits 0 against the dev database and lists no migrations
- `npm run migration:run` on a fresh database exits 0 and reports that no migrations are pending
- `npm run migration:create -- src/database/migrations/Example` creates `src/database/migrations/<timestamp>-Example.ts`
- A migration file that exists on disk but isn't exported from the barrel makes `npm test` fail

---

### SI-01.5 — Seed runner

**Description:** Provide a dependency-free seed mechanism that runs ordered, idempotent seeders, each in its own transaction.

**Technical actions:**

1. Create `src/database/seeds/seeder.interface.ts`, defining `Seeder` (`name: string`, `run(manager: EntityManager): Promise<void>`), and document that seeders must be idempotent (upsert or exists-check) (per `project-setup/TD-03`)
2. Create `src/database/seeds/index.ts`, exporting an ordered `seeders` array (empty in this phase) (per `project-setup/TD-03`)
3. Implement `SeedRunner` in `src/database/seeds/seed-runner.ts`: it throws without touching the DB when `NODE_ENV=production`, runs seeders in array order with each inside `dataSource.transaction()`, logs each seeder name, stops at the first failure and rethrows (per `project-setup/TD-03`)
4. Create the entrypoint `src/database/seeds/run-seeds.ts`: it initializes the CLI `DataSource` from SI-01.4, runs `SeedRunner`, always destroys the DataSource, and sets `process.exitCode = 1` on error; add the npm script `seed` (`ts-node -r tsconfig-paths/register src/database/seeds/run-seeds.ts`) (per `project-setup/TD-03`)

**Tests:**

| Artifact | Layer | Test file |
|----------|-------|-----------|
| `SeedRunner` | Unit: execution order; stop on first failure; production guard; empty list is a no-op | `src/database/seeds/seed-runner.spec.ts` |
| `SeedRunner` | Integration: a failing seeder's writes are rolled back while earlier seeders' writes persist (probe table on `streamtube_test`, dropped in `afterAll`) | `src/database/seeds/seed-runner.integration.spec.ts` |

**Dependencies:** SI-01.4 — the entrypoint initializes the CLI `DataSource`

**Acceptance criteria:**

- `npm run seed` with no registered seeders exits 0 and reports that 0 seeders ran
- `NODE_ENV=production npm run seed` exits 1 without opening any write transaction
- A seeder that throws makes `npm run seed` exit 1; its partial changes aren't persisted, and changes from seeders that ran before it remain

---

### SI-01.6 — Health check endpoint

**Route:** GET /health
**Test Specs:** see `nestjs-project/specs/health.plan.md`
**Authorization:** Anonymous

**Description:** Expose `GET /health`, which reports API liveness and database reachability.

**Technical actions:**

1. Install `@nestjs/terminus@^11.0.0` (NestJS 11 compatible) (per `project-setup/TD-07`)
2. Create `src/health/health.module.ts` (imports `TerminusModule`) and `src/health/health.controller.ts`, with `GET /health` decorated with `@HealthCheck()` and calling `HealthCheckService.check()` with `TypeOrmHealthIndicator.pingCheck('database', { timeout: 1000 })` (per `project-setup/TD-07`)
3. Import `HealthModule` into `AppModule`

**Tests:** _(empty — E2E scenarios live in the Test Specs spec; no unit/integration artifacts)_

**Dependencies:** SI-01.3 — pings the TypeORM connection

**Acceptance criteria:**

- `GET /health` with the database reachable returns 200 with `{ status: "ok", info: { database: { status: "up" } } }`
- `GET /health` while the database connection is unavailable returns 503 with `status: "error"` and `database.status: "down"`
- `GET /health` needs no authentication

---

### SI-01.7 — Documentation and testing-guide alignment

**Description:** Update the agent-facing docs so they match the new database, test and tooling setup.

**Technical actions:**

1. Update `.claude/skills/testing-guide-nestjs-project` (`references/external-systems.md`, `artifacts/modules.md`, `references/gotchas.md` and any other file showing `synchronize: true`) so test DataSources use `test/utils/create-test-data-source.ts` + `runMigrations()` on `streamtube_test` (per `project-setup/TD-04`)
2. Update `nestjs-project/CLAUDE.md`: "Jest Configuration" (`test/setup-env.ts` + `.env.test` instead of `dotenv/config`), services list (`mailpit`, `streamtube_test`), first-time setup (`cp .env.example .env`, `docker compose down -v` when the init script is new), and a "Database" section (migration workflow: generate → add to barrel → run; `npm run seed`) (per `project-setup/TD-02`, `project-setup/TD-03`, `project-setup/TD-04`)
3. Add `curl http://localhost:3000/health` (expect 200) to the environment-verification commands in `nestjs-project/CLAUDE.md` (per `project-setup/TD-07`)

**Tests:** _(empty — documentation-only; verified by the grep and clean-clone ACs)_

**Dependencies:** SI-01.2 — documents the test DB and Jest setup, SI-01.4 — documents the migration workflow, SI-01.5 — documents `npm run seed`, SI-01.6 — documents the health verification command

**Acceptance criteria:**

- `grep -rn "synchronize: true" .claude/skills/testing-guide-nestjs-project` returns no matches (remaining mentions elsewhere in `.claude/` are explicit "never use" warnings)
- Following `nestjs-project/CLAUDE.md` from a clean clone (copy env, `docker compose up -d`, `npm install`, `npm test -- --runInBand`, `npm run test:e2e`) gets every suite passing with no undocumented step

---

### SI-01.8 (amendment of SI-01.1) — Single validated environment loader

**Description:** Create the one module that reads `process.env`, which validates the environment once against a schema composed from per-module fragments and returns a typed, read-only object.

**Technical actions:**

1. Create the schema fragments next to their owners, following the naming rule "prefix = namespace" (platform names `NODE_ENV` and `PORT` stay unprefixed): `src/config/app.env.ts` exports the `app` Joi fragment (`NODE_ENV` `development|test|production`, default `development`; `PORT` port, default 3000) and its `AppEnv` type; `src/database/database.env.ts` exports the `DB_*` fragment (`DB_HOST` required hostname, `DB_PORT` port default 5432, `DB_USERNAME`/`DB_PASSWORD`/`DB_DATABASE` required strings) and its `DatabaseEnv` type; the fragments import nothing from `src/config/env.ts`, which avoids an import cycle with the namespace factories (per `config-system/TD-02`, `config-system/TD-03`)
2. Create `src/config/env.ts`: it composes the fragments into one `Joi.object().keys(...)` schema, typed `Joi.ObjectSchema<Env>` where `Env = AppEnv & DatabaseEnv`, and exports `loadEnv(source = process.env)`, which validates `source` with `{ abortEarly: false, convert: true, allowUnknown: true, stripUnknown: true }`; on failure it throws one `Error` that lists every failing key; on success it returns the coerced value, deep-frozen — numbers arrive as numbers, and only declared keys are kept (per `config-system/TD-01`)
3. In the same module, export `getEnv()`: on its first call it loads `nestjs-project/.env` with dotenv `config()` (no override, so values already set by Compose or by `test/setup-env.ts` win), then calls `loadEnv()` and memoizes the result; every later call returns the same object (per `config-system/TD-01`)
4. Delete `src/config/env.validation.ts` and `src/config/env.validation.spec.ts`, which the composed schema and its spec replace (per `config-system/TD-01`)

**Tests:**

| Artifact | Layer | Test file |
|----------|-------|-----------|
| `loadEnv()` / `getEnv()` (`src/config/env.ts`) | Unit: valid source returns numeric `PORT`/`DB_PORT` and applies defaults; missing `DB_HOST`, `DB_PORT=abc` and unknown `NODE_ENV` all reported in one error; unrelated keys (e.g. `PATH`) are stripped; result is frozen; `getEnv()` returns the same instance on repeated calls | `src/config/env.spec.ts` |

**Dependencies:** none

**Acceptance criteria:**

- `loadEnv()` with a source that is missing `DB_HOST` and has `DB_PORT=abc` throws one error that names both `DB_HOST` and `DB_PORT`
- `loadEnv()` with `PORT` and `DB_PORT` unset returns `PORT === 3000` and `DB_PORT === 5432` as numbers, not strings
- The object returned by `loadEnv()` contains only the declared variables and rejects writes

---

### SI-01.9 (amendment of SI-01.1) — Namespaces mapped from the validated env and colocated with their modules

**Description:** Make the `registerAs` factories map from `getEnv()` without re-parsing or re-defaulting, and move the `database` namespace into `DatabaseModule` so `ConfigModule` no longer loads `.env` or validates on its own.

**Technical actions:**

1. Rewrite `src/config/app.config.ts` (`registerAs('app')`: `nodeEnv`, `port`) to map from `getEnv()`, with no `process.env`, `Number(...)`, `as string` or `??` defaults (per `config-system/TD-01`)
2. Move `src/config/database.config.ts` to `src/database/database.config.ts` (`registerAs('database')`: host, port, username, password, database), mapped from `getEnv()` the same way; update every import: `database.module.ts`, `data-source.ts`, `test/utils/create-test-data-source.ts` and `database.integration.spec.ts` (per `config-system/TD-02`)
3. Change `ConfigModule.forRoot` in `AppModule` to `{ isGlobal: true, cache: true, ignoreEnvFile: true, load: [appConfig] }`, removing `validationSchema` and `validationOptions`; the factory's call to `getEnv()` now does the validation, and `getEnv()` is the only code that reads `.env` (per `project-setup/TD-01`, `config-system/TD-01`)
4. In `DatabaseModule`, add `ConfigModule.forFeature(databaseConfig)` to `imports` and to the `TypeOrmModule.forRootAsync` `imports`, so the module registers its own namespace and `databaseConfig.KEY` resolves through `ConfigType<typeof databaseConfig>`; `main.ts` keeps reading the port via `appConfig.KEY` + `ConfigType` (per `config-system/TD-02`, `config-system/TD-05`)

**Tests:**

| Artifact | Layer | Test file |
|----------|-------|-----------|
| `DatabaseModule` | Integration: (updated) `DatabaseModule` compiles when `AppModule`'s `ConfigModule` loads only `appConfig`, so `databaseConfig.KEY` comes from `forFeature`; it still connects to `streamtube_test` and only the `migrations` table exists | `src/database/database.integration.spec.ts` |

**Dependencies:** SI-01.8 — the factories map from `getEnv()`

**Acceptance criteria:**

- With `.env` copied from `.env.example`, `npm run start:dev` boots and `GET /health` returns 200
- Starting the app without `DB_HOST` exits non-zero with one validation error naming `DB_HOST`, before any connection attempt
- Starting the app with `DB_PORT=abc` and `NODE_ENV=staging` exits non-zero with one error that names both variables
- Starting the app with `PORT` unset listens on 3000

---

### SI-01.10 (amendment of SI-01.5) — TypeORM CLI and seed runner on the validated config

**Description:** Make the CLI `DataSource`, the seed entrypoint and `SeedRunner` get their values from the namespace factories, so the TypeORM CLI and `npm run seed` fail fast with the same validation as the app.

**Technical actions:**

1. In `src/database/data-source.ts`, remove `import 'dotenv/config'` and build the options from `databaseConfig()` (from `src/database/database.config.ts`); validation now runs through `getEnv()` when the module is imported, before the `DataSource` is constructed, and the default export stays synchronous (per `config-system/TD-01`)
2. In `src/database/seeds/run-seeds.ts`, replace `process.env.NODE_ENV` with `appConfig().nodeEnv` for the production guard, and pass that value to `SeedRunner` (per `config-system/TD-05`)
3. In `src/database/seeds/seed-runner.ts`, make the `nodeEnv` constructor parameter required and remove its `process.env.NODE_ENV ?? 'development'` default (per `config-system/TD-01`)

**Tests:**

| Artifact | Layer | Test file |
|----------|-------|-----------|
| `SeedRunner` | Unit: (updated) every case passes `nodeEnv` explicitly; production guard still throws before any transaction | `src/database/seeds/seed-runner.spec.ts` |

**Dependencies:** SI-01.9 — uses the relocated `databaseConfig` and `appConfig` mapped from `getEnv()`

**Acceptance criteria:**

- `npm run migration:show` with `DB_HOST` removed from the environment exits non-zero with a validation error naming `DB_HOST`, without opening a connection
- `npm run migration:show` and `npm run seed` with a valid `.env` exit 0, as before
- `NODE_ENV=production npm run seed` exits 1 without opening any write transaction
- `NODE_ENV=staging npm run seed` exits 1 with a validation error naming `NODE_ENV`

---

### SI-01.11 (amendment of SI-01.1) — `.env` layout and Compose interpolation

**Description:** Make `.env.example` the commented index of every variable, grouped by namespace, and have Compose take the Postgres credentials from `.env` instead of hardcoding them.

**Technical actions:**

1. Rewrite `nestjs-project/.env.example` grouped by namespace: each block starts with a comment that names the namespace and its owning file (`# app — src/config/app.env.ts` with `NODE_ENV`, `PORT`, and `# database — src/database/database.env.ts` with `DB_*`); mark required vs. defaulted variables; values stay unchanged (`DB_HOST=db`) (per `config-system/TD-03`, `config-system/TD-04`)
2. In `compose.yml`, set the `db` service `environment` to `POSTGRES_USER=${DB_USERNAME:?set DB_USERNAME in .env}`, `POSTGRES_PASSWORD=${DB_PASSWORD:?…}` and `POSTGRES_DB=${DB_DATABASE:?…}`; Compose interpolates these from `nestjs-project/.env` and refuses to start when one is missing (per `config-system/TD-04`)
3. Change the `db` healthcheck to `pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}`; the `$$` escape makes the container's shell expand the variables, so the user name is no longer hardcoded (per `config-system/TD-04`)
4. Keep `.env.test` as an overlay containing only `NODE_ENV=test` and `DB_DATABASE=streamtube_test`; leave `docker/postgres/init/01-create-test-database.sql` unchanged — it still hardcodes the `streamtube` owner and the `streamtube_test` name, and that duplication is out of scope for this refactor (per `config-system/TD-04`)

**Tests:** _(empty — env and Compose files only; verified by the `docker compose config` ACs)_

**Dependencies:** SI-01.8 — the `.env.example` blocks mirror the env schema fragments

**Acceptance criteria:**

- `docker compose config` with `.env` copied from `.env.example` shows `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB` equal to the `DB_USERNAME`, `DB_PASSWORD` and `DB_DATABASE` values in `.env`
- `docker compose config` with `DB_PASSWORD` removed from `.env` fails with an error naming `DB_PASSWORD`
- After `docker compose down -v && docker compose up -d`, the `db` service reaches `healthy`, and the app connects with the credentials from `.env`
- Every variable declared in `src/config/app.env.ts` and `src/database/database.env.ts` appears in `.env.example` under its namespace block

---

### SI-01.12 (amendment of SI-01.7) — Enforce the access rule and document the convention

**Description:** Make "only the loader reads `process.env`" a lint invariant and document the configuration conventions for future namespaces (Phase 02 `mail`, `jwt`, throttling).

**Technical actions:**

1. In `eslint.config.mjs`, add `no-restricted-properties` at `error` level for `{ object: 'process', property: 'env' }`, with a message pointing to `getEnv()` and the namespace `ConfigType` injection; add a later flat-config object with `files: ['src/config/env.ts']` that turns the rule off; `test/setup-env.ts` needs no exception, because it only calls dotenv (per `config-system/TD-05`)
2. Update `nestjs-project/CLAUDE.md` with a "Configuration" section covering these rules: only `src/config/env.ts` reads `process.env`; consumers inject `@Inject(x.KEY) config: ConfigType<typeof x>`, and CLI scripts call the namespace factory; variables follow "prefix = namespace", with `NODE_ENV` and `PORT` unprefixed; adding a namespace takes four steps — create `<module>/<name>.env.ts` (Joi fragment + type), add it to the composed schema in `src/config/env.ts`, create `<module>/<name>.config.ts` with `registerAs` mapping from `getEnv()`, then add `ConfigModule.forFeature()` to the owning module and a block to `.env.example` (per `config-system/TD-01`, `config-system/TD-02`, `config-system/TD-03`, `config-system/TD-05`)
3. In the same file, update the "Jest Configuration" and setup notes: `test/setup-env.ts` still pre-populates `process.env` from `.env.test` then `.env`, and `getEnv()` then validates that merged environment; Compose credentials now come from `.env` (per `config-system/TD-04`)

**Tests:** _(empty — lint rule and docs only; verified by the `npm run lint` and clean-clone ACs)_

**Dependencies:** SI-01.9 — namespaces already map from `getEnv()`, SI-01.10 — CLI and seeds no longer read `process.env`, SI-01.11 — documents the `.env` layout and Compose credentials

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

_Domain error format is defined in Phase 02 (Domain Exception Filter and uniform error shape — TD-07 and TD-23 in `docs/decisions/technical-decisions-auth-backend.md`); Phase 01 introduces no domain errors and the 503 body keeps the Terminus report._

### Authorization Matrix

| Endpoint | Anonymous | Authenticated | Owner |
|----------|-----------|---------------|-------|
| GET /health | ✓ | ✓ | ✓ |

---

## Dependency Map

SI-01.1 (root)
└── SI-01.2 — depends on SI-01.1 (test env overlays the validated env and `.env`)
    └── SI-01.3 — depends on SI-01.1, SI-01.2 (consumes the `database` namespace; integration spec runs on `streamtube_test`)
        ├── SI-01.4 — depends on SI-01.3 (reuses the base options builder and migrations barrel)
        │   └── SI-01.5 — depends on SI-01.4 (seed entrypoint initializes the CLI `DataSource`)
        │       └── SI-01.7 — depends on SI-01.2, SI-01.4, SI-01.5, SI-01.6 (documents test DB, migration, seed and health workflows)
        └── SI-01.6 — depends on SI-01.3 (pings the TypeORM connection)
SI-01.8 (root, independent)
├── SI-01.9 — depends on SI-01.8 (factories map from `getEnv()`)
│   └── SI-01.10 — depends on SI-01.9 (uses relocated `databaseConfig` and `appConfig`)
│       └── SI-01.12 — depends on SI-01.9, SI-01.10, SI-01.11 (lint rule and docs need the finished refactor)
└── SI-01.11 — depends on SI-01.8 (`.env.example` blocks mirror the env schema fragments)

---

## Deliverables

- [ ] SI-01.1 — Environment configuration
- [ ] SI-01.2 — Test database and Jest setup
- [ ] SI-01.3 — TypeORM connection
- [ ] SI-01.4 — Migration CLI tooling
- [ ] SI-01.5 — Seed runner
- [ ] SI-01.6 — Health check endpoint
- [ ] SI-01.7 — Documentation and testing-guide alignment
- [ ] SI-01.8 — Single validated environment loader
- [ ] SI-01.9 — Namespaces mapped from the validated env and colocated with their modules
- [ ] SI-01.10 — TypeORM CLI and seed runner on the validated config
- [ ] SI-01.11 — `.env` layout and Compose interpolation
- [ ] SI-01.12 — Enforce the access rule and document the convention

**Full test suites:**

- [ ] Backend tests pass (`docker compose exec nestjs-api npm test -- --runInBand`)
- [ ] E2E tests pass (`docker compose exec nestjs-api npm run test:e2e`)
- [ ] Type/compilation checks pass (`docker compose exec nestjs-api npx tsc --noEmit`)
- [ ] Lint passes (`docker compose exec nestjs-api npm run lint`)
- [ ] Project builds successfully (`docker compose exec nestjs-api npm run build`)

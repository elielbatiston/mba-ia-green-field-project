# Phase 01 — Project Setup

## Objective

Give `nestjs-project` validated configuration, a PostgreSQL connection through TypeORM, migration and seed tooling, an isolated test database, and a health check, all running inside the existing Docker Compose environment.

**Baseline (already delivered, not re-planned):** monorepo layout (`nestjs-project/`, `docs/`), NestJS 11 project initialized, `nestjs-project/compose.yml` with `nestjs-api`, `db` (PostgreSQL 17) and `mailpit`, and the AI-coding foundation (`CLAUDE.md` files, `.claude/rules`, `.claude/skills`, Context7 and Postgres MCPs).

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
```

## Deliverables

- [ ] App fails fast on invalid/missing env vars; `.env.example` committed
- [ ] `streamtube_test` database provisioned by the Postgres init script
- [ ] App connects to PostgreSQL via TypeORM with `synchronize: false` and runs migrations on boot
- [ ] `migration:generate|create|run|revert|show` npm scripts work inside the container
- [ ] `npm run seed` runs ordered, transactional seeders
- [ ] `GET /health` reports database status
- [ ] Testing guide and `nestjs-project/CLAUDE.md` reflect migrations-based tests on `streamtube_test`
- [ ] All SI tests pass (`docker compose exec nestjs-api npm test -- --runInBand`)
- [ ] E2E tests pass (`docker compose exec nestjs-api npm run test:e2e`)
- [ ] Type/compilation check passes (`docker compose exec nestjs-api npx tsc --noEmit`)
- [ ] Lint passes (`docker compose exec nestjs-api npm run lint`)
- [ ] Project builds successfully (`docker compose exec nestjs-api npm run build`)

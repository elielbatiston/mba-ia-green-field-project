---
scope_type: phase
related_phases: [1]
status: decided
date: 2026-12-09
scope_description: "Backend foundation: environment configuration, TypeORM connection, migration execution, seed mechanism, test database isolation, PostgreSQL schema, Compose layout, and health check."
---

# Technical Decisions — Phase 01: Configuração Base do Projeto

_Subprojects in scope:_

- `nestjs-project/` — configuration, database connection, migrations, seeds, test database, and health check.
- `next-frontend/` — deferred (per `docs/project-plan.md`, the frontend will be created later). No open decision in this document.

_Baseline already delivered before these decisions:_ monorepo layout, NestJS 11 project initialized, `nestjs-project/compose.yml` (`nestjs-api`, `db`, `mailpit`), and the AI-coding foundation (`CLAUDE.md` files, `.claude/rules`, `.claude/skills`, MCPs).

> These TDs were originally recorded as one-line choices. They were documented retroactively on 2026-12-15 in the `/research` format, from the original Decisions Summary and the Phase 01 plan (now `docs/phases/phase-01-project-setup/phase-01-project-setup.md`). Options that the summary does not name were reconstructed. Decisions are unchanged.

---

## TD-01: Environment Configuration

**Scope:** Backend

**Capability:** Transversal — covers: "Ambiente de desenvolvimento local com todos os serviços via Docker Compose"; "Estrutura inicial do banco de dados PostgreSQL (schema, migrations e seeds) (sem tabelas ainda)"

**Context:** The app, the database connection and the Compose services all depend on environment variables (`NODE_ENV`, `PORT`, `DB_*`). A missing or malformed variable should stop the app at startup instead of failing later at first use, and consumers need typed access to the values.

**Options:**

### Option A: `@nestjs/config` + Joi `validationSchema`
- `ConfigModule.forRoot` validates the environment against a Joi schema at startup and exposes typed `registerAs` namespaces (`app`, `database`) consumed through `ConfigType`.
- **Pros:** Official NestJS path; fail-fast with every error reported (`abortEarly: false`); defaults and coercion declared once in the schema.
- **Cons:** Adds `joi`; validated values are only written back to `process.env` as strings, so namespace factories re-parse them.

### Option B: `@nestjs/config` + class-validator `validate()`
- A class decorated with class-validator rules is passed as the `validate` function of `ConfigModule.forRoot`.
- **Pros:** Same decorator style as future DTOs; no Joi dependency.
- **Cons:** More boilerplate (class + `plainToInstance` + `validateSync`); class-validator is not installed yet in this phase.

### Option C: Plain `dotenv` + direct `process.env` reads
- Load `.env` with `dotenv` and read `process.env` wherever a value is needed.
- **Pros:** No framework module; smallest setup.
- **Cons:** No validation or typing; errors surface only at first use; reads scattered across the codebase.

**Recommendation:** Option A — the documented NestJS approach gives fail-fast validation and typed namespaces with the least custom code.

**Decision:** A (`@nestjs/config` + Joi `validationSchema`, typed `registerAs` namespaces `app` and `database`)

**Libraries:** @nestjs/config, joi

**Revisions:**
- 2026-12-09 — Joi validation moved out of `ConfigModule.forRoot({ validationSchema })` into the single `loadEnv()`/`getEnv()` loader; `registerAs` namespaces now map from the validated env and live with their owning modules. Rationale: see config-system/TD-01 and config-system/TD-02.

---

## TD-02: Migration Execution

**Scope:** Backend

**Capability:** Estrutura inicial do banco de dados PostgreSQL (schema, migrations e seeds) (sem tabelas ainda)

**Context:** With `synchronize` disabled, the schema evolves only through migrations. Pending migrations have to be applied in every environment (dev containers, tests, CI), and it must be decided whether the app applies them itself or a developer does.

**Options:**

### Option A: Manual npm scripts only
- npm scripts wrapping the TypeORM CLI (`migration:generate`, `migration:create`, `migration:run`, `migration:revert`, `migration:show`); the app never runs migrations by itself.
- **Pros:** Schema changes happen only on explicit command; no surprise DDL on startup.
- **Cons:** Easy to forget `migration:run` after pulling; every environment needs an extra step.

### Option B: Auto-run on app boot + CLI scripts
- `migrationsRun: true` in the app's TypeORM options applies pending migrations at startup; the same npm scripts remain for generating, reverting and inspecting.
- **Pros:** Every container start runs on the current schema; no extra step in dev or CI.
- **Cons:** DDL runs on startup; a failing migration prevents the app from booting.

**Recommendation:** Option A — schema changes stay explicit.

**Decision:** B (auto-run on app boot with `migrationsRun: true`, plus the CLI scripts) — diverged from the Recommendation; the rationale was not recorded.

**Libraries:** typeorm, @nestjs/typeorm

---

## TD-03: Seed Mechanism

**Scope:** Backend

**Capability:** Estrutura inicial do banco de dados PostgreSQL (schema, migrations e seeds) (sem tabelas ainda)

**Context:** The phase requires a seed mechanism, even though there are no tables yet. Seeds must be idempotent, must never run in production, and must not leave partial data behind when one of them fails.

**Options:**

### Option A: Custom seed runner
- A ts-node entrypoint (`npm run seed`) runs an ordered array of `Seeder` classes, each inside its own `dataSource.transaction()`, and stops at the first failure.
- **Pros:** No extra dependency; full control over ordering, transactions and the production guard.
- **Cons:** A small runner to maintain.

### Option B: `typeorm-extension` seeders
- Use the community package's seeder and factory API with its CLI.
- **Pros:** Ready-made CLI and factories for test data.
- **Cons:** Extra dependency with its own conventions and config; more than an empty seed list needs.

### Option C: Seeds as migrations or SQL scripts
- Insert reference data through migrations or raw SQL files.
- **Pros:** Nothing new to build.
- **Cons:** Mixes data with schema history; dev-only data would reach production.

**Recommendation:** Option A — a few dozen lines cover ordering, per-seeder transactions and the production guard without a new dependency.

**Decision:** A (custom seed runner; ordered `Seeder` classes, each in its own transaction; no extra dependency)

---

## TD-04: Test Database and Test Schema Source

**Scope:** Backend

**Capability:** Transversal — covers: "Estrutura inicial do banco de dados PostgreSQL (schema, migrations e seeds) (sem tabelas ainda)"; "Ambiente de desenvolvimento local com todos os serviços via Docker Compose"

**Context:** Integration and e2e tests need a database isolated from development data. The testing guide builds test schemas with `synchronize: true`, while `.claude/rules/typeorm-migrations.md` forbids `synchronize` in every environment.

**Options:**

### Option A: Separate `streamtube_test` database built from migrations
- A Postgres init script on the `db` service creates `streamtube_test`; tests point to it through `.env.test` and build the schema with `runMigrations()`, never `synchronize`.
- **Pros:** Tests run against the same schema as production; follows the migrations rule; no extra container.
- **Cons:** Contradicts the testing guide, which has to be updated; the init script runs only on a fresh volume.

### Option B: Separate database with `synchronize: true`
- Same test database, but the schema comes from the entities.
- **Pros:** Matches the testing guide as written; no migrations needed in tests.
- **Cons:** Breaks the migrations rule; tests can pass against a schema that migrations never produce.

### Option C: Testcontainers
- Each test run starts a disposable Postgres container.
- **Pros:** Full isolation per run.
- **Cons:** Needs Docker-in-Docker inside the dev container; slower startup; new dependency.

**Recommendation:** Option A — tests exercise the real migrations, and the existing `db` service is enough.

**Decision:** A (migrations on a separate `streamtube_test` database, created by a Postgres init script; no `synchronize`). This resolves the conflict between the testing guide (`synchronize: true`) and `.claude/rules/typeorm-migrations.md` (synchronize forbidden in every environment); the testing guide will be updated to match.

---

## TD-05: Docker Compose Location

**Scope:** Repo-wide

**Capability:** Transversal — covers: "Ambiente de desenvolvimento local com todos os serviços via Docker Compose"; "Repositório com estrutura de monorepo (frontend e backend)"

**Context:** `compose.yml` already lives in `nestjs-project/`. The repository is a monorepo, and the frontend will need its own service later, so a root-level Compose file is the alternative.

**Options:**

### Option A: Keep `nestjs-project/compose.yml`
- Leave the Compose file next to the backend it serves; revisit when `next-frontend/` is initialized.
- **Pros:** No change to the delivered baseline; paths and docs stay valid.
- **Cons:** Will likely move when the frontend joins, which means updating docs then.

### Option B: Move to the monorepo root now
- One root `compose.yml` with build contexts pointing at each subproject.
- **Pros:** Ready for the frontend; one entry point for the whole stack.
- **Cons:** Changes setup docs and paths for a frontend that doesn't exist yet.

**Recommendation:** Option A — there is nothing else to orchestrate until the frontend exists.

**Decision:** A (keep `nestjs-project/compose.yml`; the move to the monorepo root will be decided when `next-frontend/` is initialized)

**Revisions:**
- 2026-12-16 — With `next-frontend/` initialized, a root `compose.yml` `include`s `nestjs-project/compose.yml` and a new `next-frontend/compose.yml`; every file declares `name: streamtube`. Rationale: each service file stays next to its project and resolves its own relative paths and `.env`; one network lets the frontend reach `nestjs-api` by name; the shared project name makes `docker compose` run at the root or in a subproject manage the same containers.

---

## TD-06: PostgreSQL Schema

**Scope:** Backend

**Capability:** Estrutura inicial do banco de dados PostgreSQL (schema, migrations e seeds) (sem tabelas ainda)

**Context:** The phase sets up the initial database structure. Tables, the `migrations` table and the test database all have to live in some PostgreSQL schema.

**Options:**

### Option A: Default `public` schema
- No `schema` option in the TypeORM config; everything lives in `public`.
- **Pros:** Zero configuration; matches the defaults of TypeORM and the Postgres tooling.
- **Cons:** No namespace separation if other applications ever share the database.

### Option B: Dedicated schema (e.g. `streamtube`)
- Create the schema in a migration or init script and set `schema` in the DataSource options.
- **Pros:** Explicit namespace; easier to share a database instance.
- **Cons:** Extra setup in migrations, the test database and tooling; no current need.

**Recommendation:** Option A — the database belongs to this application only.

**Decision:** A (default `public` schema; no custom schema)

---

## TD-07: Health Check

**Scope:** Backend

**Capability:** Ambiente de desenvolvimento local com todos os serviços via Docker Compose

**Context:** Confirming that the environment works needs an endpoint that reports API liveness and database reachability, usable by developers and later by container health checks.

**Options:**

### Option A: `@nestjs/terminus`
- `GET /health` uses `HealthCheckService` with `TypeOrmHealthIndicator.pingCheck('database')`.
- **Pros:** Official NestJS module; standard response shape; indicators for other services can be added later.
- **Cons:** One more dependency.

### Option B: Custom controller
- A controller runs `SELECT 1` through the DataSource and returns a hand-built response.
- **Pros:** No dependency.
- **Cons:** Response shape, timeouts and error handling all have to be built by hand.

**Recommendation:** Option A — the official module covers the database ping and later indicators with no custom code.

**Decision:** A (`GET /health` via `@nestjs/terminus`, pinging the database through `TypeOrmHealthIndicator`)

**Libraries:** @nestjs/terminus

---

## Decisions Summary

| ID | Scope | Decision | Recommendation | Choice |
|----|-------|----------|---------------|--------|
| TD-01 | Backend | Environment Configuration | @nestjs/config + Joi | A (@nestjs/config + Joi validationSchema) |
| TD-02 | Backend | Migration Execution | Manual npm scripts | B (Auto-run on app boot + CLI scripts) |
| TD-03 | Backend | Seed Mechanism | Custom seed runner | A (Custom seed runner) |
| TD-04 | Backend | Test Database / Schema Source | Migrations + streamtube_test | A (Migrations on separate `streamtube_test` DB; no synchronize) |
| TD-05 | Repo-wide | Docker Compose Location | Keep in nestjs-project/ | A (Keep in `nestjs-project/`) |
| TD-06 | Backend | PostgreSQL Schema | Default public | A (Default `public`) |
| TD-07 | Backend | Health Check | @nestjs/terminus | A (`GET /health` via @nestjs/terminus) |

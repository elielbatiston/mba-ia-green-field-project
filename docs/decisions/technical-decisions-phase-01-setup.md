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

---

## TD-01: Environment Configuration

**Choice:** `@nestjs/config` with a Joi `validationSchema`. The app fails fast at startup when a variable is missing or invalid. Values are exposed as typed `registerAs` namespaces (`app`, `database`).

## TD-02: Migration Execution

**Choice:** Pending migrations run automatically on app boot (`migrationsRun: true`). npm scripts wrapping the TypeORM CLI handle `migration:generate`, `migration:create`, `migration:run`, `migration:revert` and `migration:show`.

## TD-03: Seed Mechanism

**Choice:** A custom seed runner (a ts-node script) that runs ordered `Seeder` classes, each in its own transaction. No extra dependency.

## TD-04: Test Database and Test Schema Source

**Choice:** Tests use a separate `streamtube_test` database, created by a Postgres init script. Tests build their schema by applying migrations and never use `synchronize`. This resolves the conflict between the testing guide (`synchronize: true`) and `.claude/rules/typeorm-migrations.md` (synchronize forbidden in every environment); the testing guide will be updated to match.

## TD-05: Docker Compose Location

**Choice:** Keep `nestjs-project/compose.yml`. Moving it to the monorepo root will be decided when `next-frontend/` is initialized.

## TD-06: PostgreSQL Schema

**Choice:** The default `public` schema. No custom schema.

## TD-07: Health Check

**Choice:** `@nestjs/terminus` exposing `GET /health`, which pings the database through `TypeOrmHealthIndicator`.

---

## Decisions Summary

| ID | Decision | Recommendation | Choice |
|----|----------|---------------|--------|
| TD-01 | Environment Configuration | @nestjs/config + Joi | A (@nestjs/config + Joi validationSchema) |
| TD-02 | Migration Execution | Manual npm scripts | B (Auto-run on app boot + CLI scripts) |
| TD-03 | Seed Mechanism | Custom seed runner | A (Custom seed runner) |
| TD-04 | Test Database / Schema Source | Migrations + streamtube_test | A (Migrations on separate `streamtube_test` DB; no synchronize) |
| TD-05 | Docker Compose Location | Keep in nestjs-project/ | A (Keep in `nestjs-project/`) |
| TD-06 | PostgreSQL Schema | Default public | A (Default `public`) |
| TD-07 | Health Check | @nestjs/terminus | A (`GET /health` via @nestjs/terminus) |

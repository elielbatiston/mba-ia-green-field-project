---
kind: phase
name: phase-01-project-setup
sources_mtime:
  docs/project-plan.md: "2026-12-07 13:03:00.334397729 -0300"
  docs/decisions/technical-decisions-project-setup.md: "2026-12-16 07:32:51.004638172 -0300"
  docs/decisions/technical-decisions-config-system.md: "2026-12-16 07:32:51.003638125 -0300"
  docs/phases/phase-01-project-setup/library-refs.md: "2026-12-16 07:36:25.667679663 -0300"
  .claude/skills/testing-guide-nestjs-project/SKILL.md: "2026-12-14 08:04:47.383478584 -0300"
---

# phase-01-project-setup — Context

## Scope

**Phase name:** Configuração Base do Projeto
**Capabilities** (literal, `docs/project-plan.md`):

- Repositório com estrutura de monorepo (frontend e backend)
- Projeto Next.js (frontend) (será criado depois, não agora) e Nest.js (backend) inicializados
- Ambiente de desenvolvimento local com todos os serviços via Docker Compose
- Estrutura inicial do banco de dados PostgreSQL (schema, migrations e seeds) (sem tabelas ainda)
- Fundação de IA para coding.

**Out of scope:** _Not specified._
**Deliverables:** ambiente de desenvolvimento funcional, banco de dados configurado.
**Affected subprojects:**

- `nestjs-project` — "Projeto Next.js (frontend) (será criado depois, não agora) e Nest.js (backend) inicializados"
- `next-frontend` — "Projeto Next.js (frontend) (será criado depois, não agora)"

**Deferred subprojects:** next-frontend
**Sequencing notes:** "Projeto Next.js (frontend) (será criado depois, não agora) e Nest.js (backend) inicializados"

**Neighbors (for boundary detection only):**

- **Phase 00:** _No phase 00 defined._
- **Phase 02:** Fase 02 — Cadastro, Login e Gerenciamento de Conta. "Depende de: Fase 01"

## Decisions Index

| Ref | Source | Scope | Topic | Status | Decision | Libraries |
|-----|--------|-------|-------|--------|----------|-----------|
| project-setup/TD-01 | phase | Backend | Environment Configuration | decided | A | @nestjs/config, joi |
|     └─ Last revision: 2026-12-09 — Joi validation moved out of `ConfigModule.forRoot({ validationSchema })` into… | | | | | | |
| project-setup/TD-02 | phase | Backend | Migration Execution | decided | B | typeorm, @nestjs/typeorm |
| project-setup/TD-03 | phase | Backend | Seed Mechanism | decided | A | — |
| project-setup/TD-04 | phase | Backend | Test Database and Test Schema Source | decided | A | — |
| project-setup/TD-05 | phase | Repo-wide | Docker Compose Location | decided | A | — |
| project-setup/TD-06 | phase | Backend | PostgreSQL Schema | decided | A | — |
| project-setup/TD-07 | phase | Backend | Health Check | decided | A | @nestjs/terminus |
| config-system/TD-01 | ad-hoc | Backend | Single source of validated config (who reads `process.env`) | decided | A | joi, dotenv |
| config-system/TD-02 | ad-hoc | Backend | Location of config namespaces and their validation schemas | decided | B | @nestjs/config |
| config-system/TD-03 | ad-hoc | Backend | Environment variable naming convention | decided | A | — |
| config-system/TD-04 | ad-hoc | Repo-wide | `.env` files layout and Compose integration | decided | A | — |
| config-system/TD-05 | ad-hoc | Backend | Consumer access pattern and enforcement | decided | A | @nestjs/config |

_Source files:_

- project-setup — `docs/decisions/technical-decisions-project-setup.md` (scope_type: phase, related_phases: [1])
- config-system — `docs/decisions/technical-decisions-config-system.md` (scope_type: ad-hoc, related_phases: [1])

## Capability Coverage

| Capability (from project-plan.md) | Covered by |
|-----------------------------------|------------|
| Repositório com estrutura de monorepo (frontend e backend) | project-setup/TD-05 |
| Projeto Next.js (frontend) (será criado depois, não agora) e Nest.js (backend) inicializados | — _(no TD yet — plan-validate will flag as MD)_ |
| Ambiente de desenvolvimento local com todos os serviços via Docker Compose | project-setup/TD-01, project-setup/TD-04, project-setup/TD-05, project-setup/TD-07, config-system/TD-01, config-system/TD-02, config-system/TD-03, config-system/TD-04, config-system/TD-05 |
| Estrutura inicial do banco de dados PostgreSQL (schema, migrations e seeds) (sem tabelas ainda) | project-setup/TD-01, project-setup/TD-02, project-setup/TD-03, project-setup/TD-04, project-setup/TD-06, config-system/TD-01, config-system/TD-02, config-system/TD-03, config-system/TD-05 |
| Fundação de IA para coding. | — _(no TD yet — plan-validate will flag as MD)_ |

## Decisions Detail

### project-setup/TD-01

**Recommendation:** the documented NestJS approach gives fail-fast validation and typed namespaces with the least custom code.
**Libraries:** @nestjs/config, joi

**Revisions:**
- 2026-12-09 — Joi validation moved out of `ConfigModule.forRoot({ validationSchema })` into the single `loadEnv()`/`getEnv()` loader; `registerAs` namespaces now map from the validated env and live with their owning modules. Rationale: see config-system/TD-01 and config-system/TD-02.

### project-setup/TD-02

**Recommendation:** schema changes stay explicit.
**Libraries:** typeorm, @nestjs/typeorm

### project-setup/TD-03

**Recommendation:** a few dozen lines cover ordering, per-seeder transactions and the production guard without a new dependency.
**Libraries:** —

### project-setup/TD-04

**Recommendation:** tests exercise the real migrations, and the existing `db` service is enough.
**Libraries:** —

### project-setup/TD-05

**Recommendation:** there is nothing else to orchestrate until the frontend exists.
**Libraries:** —

### project-setup/TD-06

**Recommendation:** the database belongs to this application only.
**Libraries:** —

### project-setup/TD-07

**Recommendation:** the official module covers the database ping and later indicators with no custom code.
**Libraries:** @nestjs/terminus

### config-system/TD-01

**Recommendation:** a single synchronous loader serves Nest, the TypeORM CLI and seeds with the same validated values, and removes the duplicated defaults; B adds async bootstrap to a CLI that expects a synchronous `DataSource`.
**Libraries:** joi, dotenv

### config-system/TD-02

**Recommendation:** matches the project's Single Responsibility rule and keeps Phase 02+ additions local to their module, while `.env.example` stays the human-readable index of all variables.
**Libraries:** @nestjs/config

### config-system/TD-03

**Recommendation:** it is already the pattern in use, keeps a direct link between variable, namespace and module (TD-02), and avoids URL parsing; B remains an option for a future production platform.
**Libraries:** —

### config-system/TD-04

**Recommendation:** removes the only real duplication today with a minimal change, and the existing `.env.test` overlay already covers the test environment.
**Libraries:** —

### config-system/TD-05

**Recommendation:** strongest typing, already the pattern in the codebase, and the lint rule turns "never read env directly" into something CI checks.
**Libraries:** @nestjs/config

## Inherited Decisions Detail

_No inherited TD details._

## Inherited Conventions

_No conventions inherited (no prior phases)._

## Inherited Deferred Capabilities

_No inherited deferred capabilities._

## Non-UI / Deferred Capabilities

_None._

## Testing Requirements

### nestjs-project

| Artifact type | Required layers |
|---------------|-----------------|
| Entity (`*.entity.ts`) | Integration: constraints, defaults, `select: false` |
| Service with branching + DB | Unit: branch logic (mock repo) + Integration: DB contract |
| Service with DB only (no branching) | Integration: DB contract |
| Service with configured lib (JWT, cache) | Unit: real lib with test config |
| Service with side-effect dep (email, storage) | Integration: real capture service (Mailpit) or local adapter |
| Module with configured imports | Compilation test: unit, or integration if it connects to the database |
| Controller | E2E only — do NOT write unit tests |
| DTO | E2E: one validation wiring test per endpoint |
| Guard (delegates to service for business logic) | E2E + Unit if complex internal logic |
| Guard (simple, delegates to Passport) | E2E only |
| Strategy (Passport) | E2E via guard |
| Pipe (custom transformation/validation) | Unit |
| Interceptor (response transform, logging) | Unit and/or E2E |
| Exception Filter | Unit + E2E |
| Middleware | E2E |

### next-frontend

_Deferred subproject — testing requirements will be defined when the testing-guide skill is created._

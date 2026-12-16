---
scope_type: ad-hoc
related_phases: [1]
status: decided
date: 2026-12-09
scope_description: "Typed, single-source configuration layer for nestjs-project (no direct process.env reads) and the organization/naming of environment variables."
---

# Technical Decisions — Configuration System and Environment Variable Organization

_Subprojects in scope:_

- `nestjs-project/` — receives a single, validated, typed configuration source consumed by the Nest runtime, the TypeORM CLI and the seed runner; env files and Compose are reorganized around it.
- `next-frontend/` — not initialized yet (per `docs/project-plan.md`). No open decision in this document.

_Relation to prior decisions:_ this document **refines** `project-setup/TD-01` (`docs/decisions/technical-decisions-project-setup.md`) (`@nestjs/config` + Joi `validationSchema` + `registerAs` namespaces). That choice is kept as a hard constraint; nothing here supersedes it.

_Current state (why this research exists):_

- `src/config/app.config.ts` and `src/config/database.config.ts` re-read `process.env` and re-parse values (`Number(...)`, `as string`), duplicating the defaults already declared in the Joi schema.
- In the installed `@nestjs/config@4.0.4`, `ConfigModule` writes validated values back to `process.env` only for keys **not already set**, and stringified (`assignVariablesToProcess`). Joi-coerced types therefore never reach the `registerAs` factories — each factory re-coerces on its own.
- `src/database/data-source.ts` (TypeORM CLI and seeds) loads `.env` via `dotenv/config` and calls `databaseConfig()` **without any Joi validation**.
- `src/database/seeds/run-seeds.ts` reads `process.env.NODE_ENV` directly.
- `compose.yml` hardcodes `POSTGRES_USER/PASSWORD/DB`, duplicating the `DB_*` values of `.env`.
- Phase 02 adds JWT, mail and rate-limit variables: the organization should scale before that.

---

## TD-01: Single source of validated config (who reads `process.env`)

**Scope:** Backend

**Capability:** Transversal — covers: "Ambiente de desenvolvimento local com todos os serviços via Docker Compose"; "Estrutura inicial do banco de dados PostgreSQL (schema, migrations e seeds) (sem tabelas ainda)"

**Context:** Three execution contexts need configuration: the Nest app, the TypeORM CLI (`data-source.ts`) and the seed runner. Today each one reads `process.env` its own way, and only the Nest app validates. The goal is that application code never reads environment variables directly and that every context gets the same validated, typed values.

**Options:**

### Option A: Pure `loadEnv()` module as the only reader of `process.env`
- One module validates `process.env` once with the existing Joi schema (`abortEarly: false`, `convert: true`) and returns a typed, read-only object. `registerAs` factories map from that object (no re-parsing, no duplicated defaults). `data-source.ts` and `run-seeds.ts` call the same function.
- **Pros:** one parse/validation path for all three contexts; CLI gets fail-fast validation; types come from the validated result; no extra bootstrap cost.
- **Cons:** validation runs outside `ConfigModule`'s own `validationSchema` option (the module only `load`s the factories); one small piece of glue code to maintain.

### Option B: CLI scripts boot a minimal Nest application context
- Factories keep reading `process.env`. `data-source.ts`/`run-seeds.ts` call `NestFactory.createApplicationContext()` with a module that imports only `ConfigModule`, and read validated config from DI.
- **Pros:** reuses `ConfigModule` validation as-is; no custom loader.
- **Cons:** TypeORM CLI expects a synchronously exported `DataSource` — async bootstrap is awkward there; startup cost on every CLI call; factories still re-read and re-parse `process.env`.

### Option C: Status quo + validate inside `data-source.ts`
- Add a `envValidationSchema.validate(process.env)` call in `data-source.ts`; leave everything else unchanged.
- **Pros:** smallest change.
- **Cons:** two validation entry points; factories keep reading raw env; does not meet the "never read env directly" goal.

**Recommendation:** Option A — a single synchronous loader serves Nest, the TypeORM CLI and seeds with the same validated values, and removes the duplicated defaults; B adds async bootstrap to a CLI that expects a synchronous `DataSource`.

**Decision:** Option A — `loadEnv()` as the only reader of `process.env`.

**Libraries:** joi, dotenv

---

## TD-02: Location of config namespaces and their validation schemas

**Scope:** Backend

**Capability:** Transversal — covers: "Ambiente de desenvolvimento local com todos os serviços via Docker Compose"; "Estrutura inicial do banco de dados PostgreSQL (schema, migrations e seeds) (sem tabelas ainda)"

**Context:** Today all namespaces and one global Joi schema live in `src/config/`. Phase 02 adds `mail`, `jwt` and throttling namespaces. The project's Single Responsibility principle (root `CLAUDE.md`) says a module should own its own concerns. Depends on TD-01 (schemas must compose into the single loader).

**Options:**

### Option A: Centralized in `src/config/`
- Every `*.config.ts` and a single Joi schema stay in `src/config/`; modules import from there.
- **Pros:** one place to see every variable; simplest composition.
- **Cons:** `src/config/` grows with every feature; feature modules depend on a shared folder for their own settings; the schema file becomes a merge hotspot.

### Option B: Colocated with the owning module
- Each module owns its namespace and its Joi fragment (`src/database/database.config.ts`, later `src/mail/mail.config.ts`). The root schema composes the fragments; feature modules register their namespace with `ConfigModule.forFeature()`. Only the cross-cutting `app` namespace (`NODE_ENV`, `PORT`) stays in `src/config/`.
- **Pros:** module owns its config (SRP); adding a feature touches only its folder plus one line in the composed schema.
- **Cons:** the full variable list is spread across modules (mitigated by `.env.example`, see TD-04); composition needs care to keep one validation pass.

**Recommendation:** Option B — matches the project's Single Responsibility rule and keeps Phase 02+ additions local to their module, while `.env.example` stays the human-readable index of all variables.

**Decision:** Option B — colocated with the owning module.

**Libraries:** @nestjs/config

---

## TD-03: Environment variable naming convention

**Scope:** Backend

**Capability:** Transversal — covers: "Ambiente de desenvolvimento local com todos os serviços via Docker Compose"; "Estrutura inicial do banco de dados PostgreSQL (schema, migrations e seeds) (sem tabelas ainda)"

**Context:** Variable names are a contract shared by the Joi schema, `.env.example`, `.env.test` and `compose.yml`. A rule is needed before Phase 02 adds a new batch of variables.

**Options:**

### Option A: Prefix = namespace
- Every variable starts with the uppercase name of its namespace: `DB_*`, `MAIL_*`, `JWT_*`, `THROTTLE_*`. Platform-standard names stay unprefixed: `NODE_ENV`, `PORT`.
- **Pros:** already the de facto pattern (`DB_*`); 1:1 mapping from variable to namespace and owning module; easy to grep.
- **Cons:** more variables than a URL-based approach.

### Option B: Connection URLs + prefixed scalars
- Connections become one URL each (`DATABASE_URL`, `SMTP_URL`); other settings use prefixes.
- **Pros:** common on PaaS providers; fewer variables.
- **Cons:** URL parsing and escaping of credentials; the Postgres container still needs separate `POSTGRES_*` values, so the duplication returns.

### Option C: Nested `NAMESPACE__KEY` with automatic mapping
- Double underscore expresses nesting (`DB__HOST`), mapped into objects automatically.
- **Pros:** generic mapping, no per-key factory code.
- **Cons:** unusual convention; loses explicit typing per key; adds mapping logic.

**Recommendation:** Option A — it is already the pattern in use, keeps a direct link between variable, namespace and module (TD-02), and avoids URL parsing; B remains an option for a future production platform.

**Decision:** Option A — prefix = namespace.

---

## TD-04: `.env` files layout and Compose integration

**Scope:** Repo-wide

**Capability:** Ambiente de desenvolvimento local com todos os serviços via Docker Compose

**Context:** `.env` is read by dotenv/`ConfigModule` and by Docker Compose; `.env.test` is layered on top by `test/setup-env.ts`. The `db` service hardcodes credentials that must match `DB_*`, so changing them in one place silently breaks the other.

**Options:**

### Option A: `.env` + `.env.example` + `.env.test` overlay; Compose interpolates `DB_*`
- Keep `.env` (gitignored), `.env.example` (committed, grouped and commented by namespace — the index of every variable) and the `.env.test` overlay. The `db` service uses `${DB_USERNAME}`, `${DB_PASSWORD}`, `${DB_DATABASE}` instead of literals.
- **Pros:** removes credential duplication; current Jest setup keeps working; one file to edit locally.
- **Cons:** Compose now requires `.env` to exist before `docker compose up` (already required by the setup docs).

### Option B: Per-environment files selected by `NODE_ENV`
- `.env.development`, `.env.test`, `.env.production`, loaded through `envFilePath` based on `NODE_ENV`.
- **Pros:** explicit per-environment values.
- **Cons:** more files to keep in sync; there is no staging environment yet; the loader from TD-01 and Compose would both need the selection logic.

### Option C: Status quo
- Keep the current files and the hardcoded Compose credentials.
- **Pros:** no change.
- **Cons:** the duplication stays and grows when mail and other services get credentials.

**Recommendation:** Option A — removes the only real duplication today with a minimal change, and the existing `.env.test` overlay already covers the test environment.

**Decision:** Option A — `.env` + `.env.example` + `.env.test` overlay; Compose interpolates `DB_*`.

---

## TD-05: Consumer access pattern and enforcement

**Scope:** Backend

**Capability:** Transversal — covers: "Ambiente de desenvolvimento local com todos os serviços via Docker Compose"; "Estrutura inicial do banco de dados PostgreSQL (schema, migrations e seeds) (sem tabelas ainda)"

**Context:** Once config is validated in one place (TD-01), services, modules and `main.ts` need one way to read it, and the rule "do not read `process.env` directly" should be guaranteed rather than remembered.

**Options:**

### Option A: Inject namespaces with `ConfigType` + ESLint rule
- Consumers use `@Inject(x.KEY) config: ConfigType<typeof x>` (already used in `main.ts` and `database.module.ts`). ESLint `no-restricted-properties` forbids `process.env` everywhere except the loader file and test setup.
- **Pros:** full type inference per namespace; matches existing code; lint makes the rule an enforced invariant.
- **Cons:** one import and one decorator per injection.

### Option B: `ConfigService<Env, true>.get(..., { infer: true })`
- Consumers inject `ConfigService` with a typed generic and read dotted paths.
- **Pros:** one injectable for everything.
- **Cons:** string paths; weaker coupling between consumer and owning namespace; differs from existing code.

### Option C: Convention only
- Same as A or B, but no lint rule.
- **Pros:** no lint config change.
- **Cons:** relies on review to catch direct `process.env` reads.

**Recommendation:** Option A — strongest typing, already the pattern in the codebase, and the lint rule turns "never read env directly" into something CI checks.

**Decision:** Option A — `ConfigType` injection + ESLint rule.

**Libraries:** @nestjs/config

---

## Decisions Summary

| ID | Scope | Decision | Recommendation | Choice |
|----|-------|----------|----------------|--------|
| TD-01 | Backend | Single source of validated config | A (`loadEnv()` as only `process.env` reader) | A (`loadEnv()`) |
| TD-02 | Backend | Location of namespaces and schemas | B (Colocated with owning module) | B (Colocated) |
| TD-03 | Backend | Env var naming convention | A (Prefix = namespace) | A (Prefix = namespace) |
| TD-04 | Repo-wide | `.env` layout and Compose integration | A (`.env` + example + test overlay; Compose interpolates) | A (Compose interpolates) |
| TD-05 | Backend | Consumer access and enforcement | A (`ConfigType` injection + ESLint rule) | A (`ConfigType` + ESLint) |

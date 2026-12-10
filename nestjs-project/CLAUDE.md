# CLAUDE.md

## Environment Startup Verification

**Default behavior:** starting the environment means starting **only infrastructure services** (database, mail, etc.) — **never** start the NestJS application server unless the user explicitly asks to run/serve the project (e.g., "rode o projeto", "suba o servidor", "run the app").

After starting infrastructure, always confirm the containers are up before proceeding:

```bash
docker compose ps   # all services must show status "running"
```

Then verify each infrastructure service is actually ready to accept connections — not just running:

- **PostgreSQL:** `docker compose exec db pg_isready -U streamtube` — expect `accepting connections`

Only start the NestJS dev server (`npm run start:dev`) when the user **explicitly** asks to run the application — never as part of "start the environment".

## Development Environment

This project runs inside Docker. Always use the container for development:

```bash
# Start containers
docker compose up -d

# Install dependencies (first time only)
docker compose exec nestjs-api npm install

# Run the dev server (watch mode)
docker compose exec nestjs-api npm run start:dev
```

Services:
- `nestjs-api` — NestJS API, port `3000`
- `db` — PostgreSQL 17, port `5432`, databases `streamtube` (dev) and `streamtube_test` (tests), user/password `streamtube` (from `.env`)
- `mailpit` — SMTP capture, SMTP port `1025`, web UI at `http://localhost:8025`

First-time setup (after cloning): `cp .env.example .env`. The `streamtube_test` database is created by `docker/postgres/init/01-create-test-database.sql`, which only runs on an **empty** Postgres volume — on an existing environment run `docker compose down -v` once (this wipes the dev database).

All verification and teardown commands run on the **host machine**:

```bash
# Verify NestJS is running (expect 200 + "Hello World!")
curl http://localhost:3000

# Verify the API and its database connection (expect 200 and database "up")
curl http://localhost:3000/health

# Verify PostgreSQL is ready (runs inside the db container)
docker compose exec db pg_isready -U streamtube

# Check container logs
docker compose logs nestjs-api
docker compose logs db

# Tear down the entire environment
docker compose down
```

### Manual auth smoke test

Needs the app running (`npm run start:dev`, only when asked to run the project). Run on the **host**:

```bash
# 1. Register (expect 201). A repeated e-mail returns 409: pick another one.
curl -i http://localhost:3000/auth/register -H 'Content-Type: application/json' \
  -d '{"email":"smoke@mail.com","password":"correct-horse"}'

# 2. Open http://localhost:8025 and copy the `token=` value of the confirmation link

# 3. Confirm (expect 204)
curl -i http://localhost:3000/auth/confirm-email -H 'Content-Type: application/json' \
  -d '{"token":"<token>"}'

# 4. Log in (expect 200 with accessToken and a refresh_token cookie)
curl -i http://localhost:3000/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"smoke@mail.com","password":"correct-horse"}'

# 5. Read the profile (expect 200 with the user and its channel)
curl -i http://localhost:3000/users/me -H 'Authorization: Bearer <accessToken>'
```

## Commands

**Strict rule:** every `npm`, `npx`, `node`, `tsc`, and test command runs **inside the container**, never on the host. Running on the host causes env-var divergence (`DB_HOST` resolves to `localhost` instead of the Compose service), uses a different Node version, and produces results that do not reflect what runs in CI/prod.

### Container-only commands (always prefix with `docker compose exec nestjs-api`)

```bash
npm run start:dev                        # Dev server with hot-reload
npm run build                            # Compile to dist/
npm run start:prod                       # Run compiled build

npm test                                 # Unit tests
npm run test:watch                       # Unit tests in watch mode
npm run test:cov                         # Coverage report
npm run test:e2e                         # End-to-end tests (always with --runInBand)

npx tsc --noEmit                         # Type-check (required before declaring a task done)
npm run lint                             # ESLint with auto-fix
npm run format                           # Prettier formatting
```

### Host-only commands (Docker / connectivity probes)

```bash
docker compose ps
docker compose logs nestjs-api
docker compose exec db pg_isready -U streamtube
curl http://localhost:3000
```

### Test execution

Integration and e2e suites share a single test database. They **must** be run with `--runInBand`:

```bash
docker compose exec nestjs-api npm test -- --runInBand
docker compose exec nestjs-api npm run test:e2e   # already configured
```

Parallel execution causes FK violations, deadlocks, and cross-suite contamination because suites truncate or seed shared tables concurrently.

During active development, run only the tests related to the file being changed (`npm test -- path/to/file.spec.ts`). Before declaring a task done, run the full suite — see the global `CLAUDE.md` → "Definition of Done (Technical)".

## Long-running Processes

Commands that never exit (dev server, watch modes) must be run in background in the Bash tool — otherwise the agent blocks indefinitely waiting for the process to return.

This applies to: `start:dev`, `start:prod`, `test:watch`, and any other persistent process.

## Test Type Selection

Choose the suffix by what the test really does, not by where the code under test lives. The suffix is a contract that drives Jest config (`testRegex`, parallelism), CI steps, and reader expectations.

| Suffix                  | Purpose                                                              | DB / external I/O | Location                     |
|-------------------------|----------------------------------------------------------------------|-------------------|------------------------------|
| `*.spec.ts`             | **Unit** — pure logic, all collaborators mocked                      | Forbidden         | Next to the source file      |
| `*.integration-spec.ts` | **Integration** — exercises real DB, real repositories, real modules | Required          | Next to the source file      |
| `*.e2e-spec.ts`         | **End-to-end** — full HTTP cycle via `supertest`                     | Required          | `nestjs-project/test/`       |

A test that constructs a `TypeOrmModule.forRoot`, opens a connection, or hits the `db` service **must** be `*.integration-spec.ts`, never `*.spec.ts`. A test that boots the full Nest application and makes HTTP calls **must** be `*.e2e-spec.ts`.

Conventions for **how to write** each kind of test (mocking patterns, AAA structure, override strategies for global guards, etc.) live in `.claude/rules/nestjs-testing.md` and load when you edit a test file.

## Jest Configuration

These settings are required in `package.json` (jest config) and `test/jest-e2e.json` for the project's tests to work correctly:

- `setupFiles: ["<rootDir>/../test/setup-env.ts"]` (unit/integration) and `["<rootDir>/setup-env.ts"]` (e2e) — `test/setup-env.ts` pre-populates `process.env` from `.env.test` first and then `.env` (dotenv never overrides), so every Jest run uses `DB_DATABASE=streamtube_test` while `DB_HOST` and the credentials come from `.env`. `getEnv()` then validates that merged environment. Without the setup file, tests would hit the dev database or fail env validation.
- `testRegex: '.*\\.(spec|integration-spec)\\.ts$'` — covers both unit (`*.spec.ts`) and integration (`*.integration-spec.ts`) suffixes.

Do not add new test-file suffixes; if a new test type is needed, update the regex deliberately.

## HTTP Setup and Test Helpers

- `configureApp(app)` (`src/app.setup.ts`) is the **only** place for global HTTP setup (cookie parser, `ValidationPipe`, exception filters). `main.ts` calls it; do not register globals anywhere else.
- E2E tests boot the app through `createE2eApp()` (`test/utils/create-e2e-app.ts`), which applies `configureApp`. Never re-declare pipes or filters in a spec.
- `test/utils/mailpit.ts` — `clearMailbox()`, `waitForMessageTo(email)`, `extractToken(message)` to read the e-mails the app sent.
- `test/utils/db-cleanup.ts` — `cleanDatabase(app)` empties every table the application writes to; call it in `beforeEach`.
- Errors always have the shape `{ statusCode, error, message }`. Services throw `DomainException` subclasses (`<module>/<module>.errors.ts`), never HTTP exceptions.
- `/auth/*` is rate-limited per IP (in memory). `.env.test` raises the limits; a spec that exercises them overrides `throttleConfig.KEY`.

## Database

- Schema changes happen **only through migrations** (`synchronize` is always `false`, including in tests). The app runs pending migrations on boot (`migrationsRun: true`).
- Workflow: change the entity → `npm run migration:generate -- src/database/migrations/<Name>` → append the new class to the array in `src/database/migrations/index.ts` (a unit test fails if a file is missing from it) → `npm run migration:run`.
- Other scripts: `migration:create`, `migration:revert`, `migration:show`.
- Integration specs build their DataSource with `createTestDataSource([Entities])` (`test/utils/create-test-data-source.ts`) and call `runMigrations()`.
- Seeds: add `Seeder` classes (idempotent) to the array in `src/database/seeds/index.ts`, then `npm run seed`. It refuses to run when `NODE_ENV=production`.

## Configuration

- **Only `src/config/env.ts` reads `process.env`** (enforced by ESLint `no-restricted-properties`). It validates the environment once (Joi, composed from per-module fragments) and exposes it through `getEnv()` — a typed, frozen, memoized object that also loads `.env` without overriding variables already set.
- **Consumers** inject the namespace: `@Inject(x.KEY) config: ConfigType<typeof x>`. CLI scripts (`data-source.ts`, `run-seeds.ts`) call the namespace factory directly (`databaseConfig()`, `appConfig()`).
- **Naming:** prefix = namespace (`APP_*`, `DB_*`, `MAIL_*`, `AUTH_*`, `JWT_*`, `THROTTLE_*`); only `NODE_ENV` and `PORT` are unprefixed.
- **Namespaces:**

  | Namespace | Location | Variables |
  |---|---|---|
  | `app` | `src/config/` | `NODE_ENV`, `PORT`, `APP_FRONTEND_URL` (base of the links sent by e-mail) |
  | `database` | `src/database/` | `DB_*` |
  | `mail` | `src/mail/` | `MAIL_*` (SMTP) |
  | `auth` | `src/auth/` | `AUTH_*` (e-mail token lifetimes) |
  | `jwt` | `src/auth/jwt/` | `JWT_*` (secrets and lifetimes) |
  | `throttle` | `src/auth/` | `THROTTLE_*` (rate limits) |
- **Adding a namespace:**
  1. create `<module>/<name>.env.ts` (Joi fragment + type);
  2. add the fragment to the composed schema (and the `Env` type) in `src/config/env.ts`;
  3. create `<module>/<name>.config.ts` with `registerAs` mapping from `getEnv()` (no defaults or parsing there);
  4. add `ConfigModule.forFeature(<name>Config)` to the owning module and a block to `.env.example`.
- `.env.example` is the commented index of every variable, grouped by namespace. Compose takes the `db` credentials (`POSTGRES_*`) from `DB_USERNAME`/`DB_PASSWORD`/`DB_DATABASE` in `.env`, so `.env` must exist before `docker compose up`. `.env.test` is an overlay with `NODE_ENV=test`, `DB_DATABASE=streamtube_test` and high `THROTTLE_*` limits.

## Environment File Conventions

`.env` is parsed by both Docker Compose and `dotenv` — values containing shell-special characters (`<`, `>`, `|`, `&`, spaces) **must be quoted** or rewritten:

```dotenv
# Wrong — the unquoted angle brackets are shell redirection syntax and break parsing
MAIL_FROM=StreamTube <noreply@streamtube.local>

# Right — quote the value
MAIL_FROM="StreamTube <noreply@streamtube.local>"
```

Whenever possible, prefer storing only the bare address in `.env` and composing display names in code (e.g., in `mail.config.ts`) so the file stays shell-safe.

## Build Assets

`tsc` (and therefore `nest build`) only emits compiled `.ts` files to `dist/`. Any non-TypeScript runtime asset — Handlebars templates (`.hbs`), JSON fixtures, static config files, etc. — must be declared in `nest-cli.json` under `compilerOptions.assets` (with `watchAssets: true` for dev). Without that, the file exists in `src/` but is missing in `dist/` and runtime fails only after build.

## Architecture

NestJS with standard module structure. Source lives in `src/`, compiled output in `dist/`.

- Each domain feature gets its own module (e.g., `UsersModule`, `VideosModule`) registered in `AppModule`
- Controllers handle HTTP routing; Services hold business logic; both are scoped to their module

## Code Conventions

- **TypeScript:** `nodenext` module resolution, `ES2023` target, `strictNullChecks` on, `noImplicitAny` off
- **Decorators:** `emitDecoratorMetadata` + `experimentalDecorators` enabled — required for NestJS DI
- **Prettier:** single quotes, trailing commas everywhere
- **ESLint:** `no-explicit-any` allowed; `no-floating-promises` and `no-unsafe-argument` are warnings

## REST Conventions

This is a RESTful API. All endpoints must follow standard REST conventions — correct HTTP methods, proper status codes, plural resource nouns, and consistent URL structure. Details are enforced via rules on controller files.

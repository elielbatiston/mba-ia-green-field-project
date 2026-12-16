# CLAUDE.md

## Environment Startup Verification

**Default behavior:** starting the environment means starting **only infrastructure services** (database, mail, etc.) — **never** start the NestJS application server unless the user explicitly asks to run/serve the project (e.g., "rode o projeto", "suba o servidor", "run the app").

After starting infrastructure, always confirm the containers are up before proceeding:

```bash
docker compose ps   # all services must show status "running"
```

Then verify each infrastructure service is actually ready to accept connections — not just running:

- **PostgreSQL:** `docker compose exec db pg_isready -U streamtube` — expect `accepting connections`
- **Mailpit:** `curl http://localhost:8025/api/v1/info` — expect 200 and a JSON with its version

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
- `mailpit` — SMTP capture (nothing is delivered), SMTP port `1025`, web UI at `http://localhost:8025`

The root `compose.yml` `include`s this file and `next-frontend/compose.yml`; all of them use the project name `streamtube`, so `docker compose` run here or at the root manages the same containers (here it only sees the backend services).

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

### Manual auth smoke sequence

Needs the dev server running (only when the user asks for it). Run on the host, in order; change `EMAIL` to repeat it.

```bash
EMAIL=smoke@example.com

# 1. Register (expect 201)
curl -i http://localhost:3000/auth/register -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"smoke-password\"}"

# 2. Read the confirmation token from the email in Mailpit (also visible at http://localhost:8025).
#    The email is sent after the response, so retry for up to 10 s.
for i in $(seq 20); do
  TOKEN=$(curl -s "http://localhost:8025/view/latest.txt?query=to:$EMAIL" | grep -o 'token=[0-9a-f]\{64\}' | head -n 1 | cut -d= -f2)
  [ -n "$TOKEN" ] && break
  sleep 0.5
done

# 3. Confirm the email (expect 204)
curl -i http://localhost:3000/auth/confirm-email -H 'Content-Type: application/json' \
  -d "{\"token\":\"$TOKEN\"}"

# 4. Log in and keep the access token (empty means the login failed)
ACCESS_TOKEN=$(curl -s http://localhost:3000/auth/login -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"smoke-password\"}" | grep -o '"accessToken":"[^"]*' | cut -d'"' -f4)

# 5. Fetch the authenticated user (expect 200 with the user and their channel)
curl -i http://localhost:3000/users/me -H "Authorization: Bearer $ACCESS_TOKEN"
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

npm run openapi:export                   # Build and rewrite openapi.json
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
| `*.spec.ts`             | **Unit** — pure logic, all collaborators mocked (any `*.spec.ts` without `.integration`)                      | Forbidden         | Next to the source file      |
| `*.integration.spec.ts` | **Integration** — exercises real DB, real repositories, real modules | Required          | Next to the source file      |
| `*.e2e-spec.ts`         | **End-to-end** — full HTTP cycle via `supertest`                     | Required          | `nestjs-project/test/`       |

A test that constructs a `TypeOrmModule.forRoot`, opens a connection, or hits the `db` service **must** be `*.integration.spec.ts`, never a plain `*.spec.ts`. A test that boots the full Nest application and makes HTTP calls **must** be `*.e2e-spec.ts`.

Shared helpers live in `test/utils/` — check there before writing one. E2E suites use:

- `create-e2e-app.ts` — `createE2eApp()` boots the app with the same global setup as production (see "HTTP Setup and API Docs").
- `db-cleanup.ts` — `cleanDatabase(app)` empties every table of the app, for the `beforeEach`. Add new tables to it.
- `mailpit.ts` — reads and clears the Mailpit inbox (helpers listed in the testing guide).

Conventions for **how to write** each kind of test (mocking patterns, AAA structure, override strategies for global guards, etc.) live in `.claude/rules/nestjs-testing.md` and load when you edit a test file.

## Jest Configuration

These settings are required in `package.json` (jest config) and `test/jest-e2e.json` for the project's tests to work correctly:

- `setupFiles: ["<rootDir>/../test/setup-env.ts"]` (unit/integration) and `["<rootDir>/setup-env.ts"]` (e2e) — `test/setup-env.ts` pre-populates `process.env` from `.env.test` first and then `.env` (dotenv never overrides), so every Jest run uses `DB_DATABASE=streamtube_test` while `DB_HOST` and the credentials come from `.env`. `getEnv()` then validates that merged environment. Without the setup file, tests would hit the dev database or fail env validation.
- `test/jest-e2e.json` also runs `test/swagger-transformer.js` (the Swagger CLI plugin of `nest build`) as a ts-jest AST transformer.
- `testRegex: '.*\\.spec\\.ts$'` — covers both unit (`*.spec.ts`) and integration (`*.integration.spec.ts`) suffixes.

Do not add new test-file suffixes; if a new test type is needed, update the regex deliberately.

## Database

- Schema changes happen **only through migrations** (`synchronize` is always `false`, including in tests). The app runs pending migrations on boot (`migrationsRun: true`).
- Workflow: change the entity → `npm run migration:generate -- src/database/migrations/<Name>` → append the new class to the array in `src/database/migrations/index.ts` (a unit test fails if a file is missing from it) → `npm run migration:run`.
- Other scripts: `migration:create`, `migration:revert`, `migration:show`.
- Integration specs build their DataSource with `createTestDataSource([Entities])` (`test/utils/create-test-data-source.ts`) and call `runMigrations()`.
- Seeds: add `Seeder` classes (idempotent) to the array in `src/database/seeds/index.ts`, then `npm run seed`. It refuses to run when `NODE_ENV=production`.

## Configuration

- **Only `src/config/env.ts` reads `process.env`** (enforced by ESLint `no-restricted-properties`). It validates the environment once (Joi, composed from per-module fragments) and exposes it through `getEnv()` — a typed, frozen, memoized object that also loads `.env` without overriding variables already set.
- **Consumers** inject the namespace: `@Inject(x.KEY) config: ConfigType<typeof x>`. CLI scripts (`data-source.ts`, `run-seeds.ts`) call the namespace factory directly (`databaseConfig()`, `appConfig()`).
- **Naming:** prefix = namespace; only `NODE_ENV` and `PORT` are unprefixed.
- **Namespaces:**

  | Namespace | Variables | Files | Holds |
  |-----------|-----------|-------|-------|
  | `app` | `NODE_ENV`, `PORT`, `APP_FRONTEND_URL` | `src/config/` | environment, port, base URL of the links sent by email |
  | `database` | `DB_*` | `src/database/` | PostgreSQL connection |
  | `mail` | `MAIL_*` | `src/mail/` | SMTP transport and sender |
  | `auth` | `AUTH_*` | `src/auth/` | email token lifetimes, refresh grace window |
  | `jwt` | `JWT_*` | `src/auth/jwt/` | access and refresh secrets and lifetimes |
  | `throttle` | `THROTTLE_*` | `src/auth/` | rate limits per IP on `/auth/*` |
- **Adding a namespace:**
  1. create `<module>/<name>.env.ts` (Joi fragment + type);
  2. add the fragment to the composed schema (and the `Env` type) in `src/config/env.ts`;
  3. create `<module>/<name>.config.ts` with `registerAs` mapping from `getEnv()` (no defaults or parsing there);
  4. add `ConfigModule.forFeature(<name>Config)` to the owning module, a block to `.env.example` and a row to the table above.
- `.env.example` is the commented index of every variable, grouped by namespace. Compose takes the `db` credentials (`POSTGRES_*`) from `DB_USERNAME`/`DB_PASSWORD`/`DB_DATABASE` in `.env`, so `.env` must exist before `docker compose up`. `.env.test` is an overlay with `NODE_ENV=test`, `DB_DATABASE=streamtube_test` and high `THROTTLE_LIMIT` and `THROTTLE_STRICT_LIMIT` values so test suites aren't throttled.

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

## HTTP Setup and API Docs

- `configureApp` (`src/app.setup.ts`) is the **only** place for global HTTP setup (cookie parser, validation pipe, exception filters, Swagger). `main.ts` and the e2e tests both call it; anything set up elsewhere is missing from the tests.
- Outside production, Swagger UI is served at `http://localhost:3000/docs` and the document at `/docs-json`.
- `openapi.json` is the committed copy of that document. After changing a route or a DTO, run `npm run openapi:export`. Then run `npm run api:generate` in `next-frontend/` to regenerate the frontend types, and commit `openapi.json` and `next-frontend/lib/api/schema.d.ts` together (`npm run api:check` there fails when they are out of sync).

## REST Conventions

This is a RESTful API. All endpoints must follow standard REST conventions — correct HTTP methods, proper status codes, plural resource nouns, and consistent URL structure. Details are enforced via rules on controller files.

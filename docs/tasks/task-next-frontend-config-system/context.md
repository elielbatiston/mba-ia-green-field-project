---
kind: task
name: task-next-frontend-config-system
sources_mtime:
  docs/decisions/technical-decisions-next-frontend-config-system.md: "2026-12-17 08:02:12.712810707 -0300"
  docs/decisions/technical-decisions-config-system.md: "2026-12-16 07:54:25.003059076 -0300"
  docs/decisions/technical-decisions-openapi-docs-nestjs.md: "2026-12-16 08:23:09.581673066 -0300"
  docs/decisions/technical-decisions-project-setup.md: "2026-12-16 13:10:35.465537887 -0300"
  docs/phases/phase-02-auth-backend/context.md: "2026-12-16 07:54:25.004059108 -0300"
  .claude/skills/testing-guide-next-frontend/SKILL.md: "2026-12-16 13:55:17.559607103 -0300"
---

# task-next-frontend-config-system — Context

## Scope

> Typed, validated, single-source configuration layer for next-frontend (no scattered process.env reads), with the server/browser split Next.js imposes, plus the naming and .env layout of its environment variables — the frontend counterpart of config-system.

## Decisions Index

| Ref | Source | Scope | Topic | Status | Decision | Libraries | Renders in |
|-----|--------|-------|-------|--------|----------|-----------|------------|
| next-frontend-config-system/TD-01 | ad-hoc | Frontend | Single source of validated, typed config and the server/bro… | decided | B | zod, server-only | frontend-runtime |
| next-frontend-config-system/TD-02 | ad-hoc | Frontend | When configuration is validated (fail-fast point) | decided | A | — | frontend-runtime |
| next-frontend-config-system/TD-03 | ad-hoc | Frontend | Environment variable naming convention and canonical variab… | decided | A | — | — |
| next-frontend-config-system/TD-04 | ad-hoc | Repo-wide | `.env` files layout, test values and Compose integration | decided | B | @next/env | — |
| next-frontend-config-system/TD-05 | ad-hoc | Frontend | Consumer access pattern and enforcement | decided | A | — | — |

_Source files:_

- next-frontend-config-system — `docs/decisions/technical-decisions-next-frontend-config-system.md` (scope_type: ad-hoc, related_phases: [1, 2])

## Decisions Detail

### next-frontend-config-system/TD-01

**Recommendation:** it reproduces the backend's `getEnv()` contract on the server, adds a compile-time guard (`server-only`) that is stronger than A's runtime throw, and avoids A's jsdom `isServer` trap in component tests; A is a close second if the team prefers a library over ~40 lines of owned loader code.
**Renders in:** frontend-runtime
**Libraries:** zod, server-only

### next-frontend-config-system/TD-02

**Recommendation:** it gives fail-before-serving in dev and in the Playwright server without coupling `next build` to runtime-only values, and reuses the `instrumentation.ts` already planned for MSW; B fits only if the env modules avoid `server-only` (TD-01 Option A).
**Renders in:** frontend-runtime
**Libraries:** —

### next-frontend-config-system/TD-03

**Recommendation:** the current variables already follow it, it extends `config-system/TD-03` to the frontend with the single Next-specific marker, and it settles the MSW flag name that `next-frontend-msw-foundation` will consume.
**Libraries:** —

### next-frontend-config-system/TD-04

**Recommendation:** it gives both runners one source for test values and keeps the frontend aligned with the backend's `.env` + `.env.example` + `.env.test` layout; A is equally viable if keeping the testing guide unchanged matters more than removing two duplicated values.
**Libraries:** @next/env

### next-frontend-config-system/TD-05

**Recommendation:** it turns the rule into a lint failure exactly as `config-system/TD-05` did for the backend, at the cost of a short allowlist.
**Libraries:** —

## Inherited Decisions Detail

### auth-backend/TD-01

**Recommendation:** For a greenfield project in 2026, Argon2id is the OWASP-recommended choice. The native build dependency is a one-time Docker setup cost. The project has no legacy constraints favoring bcrypt. OWASP minimum: 19MiB memory, 2 iterations.
**Libraries:** argon2

### auth-backend/TD-02

**Recommendation:** The project plan includes only email/password auth for now, but the plugin architecture costs little and future phases may add social login. Aligns with official NestJS docs, making onboarding and maintenance easier.
**Libraries:** @nestjs/jwt

### auth-backend/TD-03

**Recommendation:** Provides the strongest security model with automatic theft detection. The DB write overhead is acceptable for a video platform (auth refresh is infrequent vs. video operations). PostgreSQL is already in the stack, so no new infrastructure needed. Race conditions can be mitigated with a short grace period for the old token.
**Libraries:** —

**Revisions:**
- 2026-12-10 — Reuse of an already-rotated token revokes only that token's family, not every token of the user, and there is no grace period; concurrent refreshes are serialized by a row lock. Rationale: settled during Phase 02 planning; see TD-13.
- 2026-12-11 — A 10-second grace period applies after all. Rationale: see TD-29, which supersedes TD-13.

### auth-backend/TD-04

**Recommendation:** Revocability is important: when a user requests a new password reset, previous tokens should be invalidated. The DB table is trivial to implement, and the tokens table can also serve future needs (e.g., API keys). Keeps email tokens decoupled from the JWT auth system.
**Libraries:** —

### auth-backend/TD-05

**Recommendation:** Best NestJS integration with minimal boilerplate. Supports SMTP (matching the architecture diagram), works with MailHog/Mailpit for local development without external dependencies, and scales to any SMTP provider in production. Template engine support (Handlebars) simplifies email formatting. No vendor lock-in.
**Libraries:** @nestjs-modules/mailer, nodemailer, handlebars

### auth-backend/TD-06

**Recommendation:** This is a backend-only project (no shared schemas with frontend), so Zod's single-source-of-truth advantage is less impactful. class-validator is the documented NestJS approach, and the project already uses decorators extensively (TypeORM entities, NestJS DI). Fewer integration surprises with NestJS 11.
**Libraries:** class-validator, class-transformer

### auth-backend/TD-07

**Recommendation:** Provides machine-readable error codes that the Next.js frontend can switch on, without the overhead of RFC 9457's URI-based type system. The project is single-consumer (first-party frontend), so a simple `{ statusCode, error, message }` format with domain codes balances clarity and simplicity. The custom filter cost is low — two small files.
**Libraries:** —

**Revisions:**
- 2026-12-10 — Framework `HttpException`s and unknown errors are also normalized to `{ statusCode, error, message }`, through an `HttpException` filter and a catch-all filter. Rationale: closes the inconsistency listed in Option A's cons; see TD-23.

### auth-backend/TD-08

**Recommendation:** Native NestJS integration is decisive: the guard system allows scoping rate limiting to `AuthModule` only via module-level `APP_GUARD`, with `@SkipThrottle()` for exemptions. The project is single-instance with no distributed requirements, so in-memory storage is sufficient. Using express-rate-limit would bypass NestJS's DI and guard lifecycle for no clear benefit.
**Libraries:** @nestjs/throttler

**Revisions:**
- 2026-12-10 — `ThrottlerGuard` is applied with `@UseGuards` on `AuthController` instead of being registered as `APP_GUARD`. Rationale: an `APP_GUARD` provider is global no matter which module declares it, so it can't scope limits to `AuthModule` as the Recommendation assumed. Limits and tiers are in TD-21.

### auth-backend/TD-09

**Recommendation:** Since DB lookup is mandatory (TD-03), JWT signature adds no security value. Opaque tokens are shorter, leak no data, and are simpler to generate.
**Libraries:** @nestjs/jwt

### auth-backend/TD-10

**Recommendation:** The platform is a video sharing service with URL-based channel handles. A strict `[a-z0-9_]` allowlist is the simplest and most portable choice: no extra dependencies, no edge cases around hyphen positioning, and the `user_<random>` fallback provides a valid handle even for extreme email prefixes. Hyphens can always be added in a future iteration if user feedback justifies it.
**Libraries:** —

### auth-backend/TD-11

**Recommendation:** keeps the 7-day token out of reach of scripts without adding CSRF machinery, because only `/auth/*` ever receives the cookie.
**Libraries:** cookie-parser

### auth-backend/TD-12

**Recommendation:** a week balances session length against how long a stolen token stays useful, and rotation already keeps active users logged in.
**Libraries:** —

### auth-backend/TD-14

**Recommendation:** per-device logout is the common expectation.
**Libraries:** —

### auth-backend/TD-15

**Recommendation:** one consistent link pattern for both flows, and the API never changes state on a GET.
**Libraries:** —

### auth-backend/TD-16

**Recommendation:** the only option where confirmation matters and users can recover.
**Libraries:** —

### auth-backend/TD-17

**Recommendation:** keeps the database consistent without coupling it to SMTP, and the resend endpoint covers the failed send.
**Libraries:** @nestjs/event-emitter

**Revisions:**
- 2026-12-11 — The email is sent by an `@nestjs/event-emitter@^3.1.0` listener that receives an event published after commit, instead of a `try/catch` in the service; the response no longer waits for SMTP. Rationale: `.claude/rules/nestjs-services.md` forbids swallowing errors in the request lifecycle and allows it in event handlers.

### auth-backend/TD-18

**Recommendation:** clear UX, and the remaining enumeration risk is bounded by the throttler.
**Libraries:** —

### auth-backend/TD-19

**Recommendation:** the reset link already proves ownership of the email, so confirming avoids a pointless second step.
**Libraries:** —

### auth-backend/TD-20

**Recommendation:** current NIST guidance, and the simplest rule for the frontend to mirror.
**Libraries:** —

### auth-backend/TD-21

**Recommendation:** the extra throttler is cheap, and it protects the endpoints that matter most.
**Libraries:** —

### auth-backend/TD-22

**Recommendation:** fits TD-10's length budget and needs no prefix scan.
**Libraries:** —

### auth-backend/TD-23

**Recommendation:** one contract for every response, which TD-07 itself flagged as the gap.
**Libraries:** —

### auth-backend/TD-24

**Recommendation:** at this phase's volume, growth is negligible.
**Libraries:** @nestjs/schedule

### auth-backend/TD-25

**Recommendation:** small cost, and a real consumer is the best proof the guard works.
**Libraries:** —

### auth-backend/TD-26

**Recommendation:** moving the toolchain to ESM is a separate, project-wide change that shouldn't ride along with an auth phase.
**Libraries:** @nestjs/jwt, @nestjs/schedule, nodemailer

### auth-backend/TD-27

**Recommendation:** the cost is one env var, and signature verification itself stops refresh tokens from being used as bearer tokens.
**Libraries:** —

### auth-backend/TD-28

**Recommendation:** keeps exploration in development without exposing the API map in production.
**Libraries:** @nestjs/swagger

### auth-backend/TD-29

**Recommendation:** unchanged from TD-13.
**Libraries:** —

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

### openapi-docs-nestjs/TD-01

**Recommendation:** it turns the existing `openapi.json` into a compile-time contract for `next-frontend/` without adding runtime generated code or making Nest's `operationId` naming part of the frontend API, and the native `fetch` underneath keeps Next 16 Server Components / Server Actions as the data-fetching path; B or C only pay off if named functions, generated hooks or MSW mocks become a real need.
**Libraries:** openapi-typescript, openapi-fetch

### openapi-docs-nestjs/TD-02

**Recommendation:** it keeps `next-frontend/` buildable on its own (leaving the Compose-location decision in `project-setup/TD-05` open) while making frontend drift a failing Definition-of-Done check, the same guarantee the backend already has through `test/openapi.e2e-spec.ts`.
**Libraries:** —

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

**Revisions:**
- 2026-12-16 — With `next-frontend/` initialized, a root `compose.yml` `include`s `nestjs-project/compose.yml` and a new `next-frontend/compose.yml`; every file declares `name: streamtube`. Rationale: each service file stays next to its project and resolves its own relative paths and `.env`; one network lets the frontend reach `nestjs-api` by name; the shared project name makes `docker compose` run at the root or in a subproject manage the same containers.

### project-setup/TD-06

**Recommendation:** the database belongs to this application only.
**Libraries:** —

### project-setup/TD-07

**Recommendation:** the official module covers the database ping and later indicators with no custom code.
**Libraries:** @nestjs/terminus

## Inherited Conventions

_No conventions inherited. The latest completed phase is Phase 02 (auth-backend), and it has no `Conventions to Match` in its phase doc and no `Inherited Conventions` in its context.md._

## Inherited Deferred Capabilities

_No inherited deferred capabilities._

## UI Inventory

_Frontend-runtime only — no screen inventory needed for this phase.
Run /screen-inventory next-frontend-config-system if a UI surface is added in a future revision._

## Non-UI / Deferred Capabilities

_None._

## Testing Requirements

### next-frontend

> Test stack decided but not installed (`docs/frontend-backlog.md` → "Install the test tooling"); the guide says not to write tests before that task is done.

| Artifact created | Required tests |
|---|---|
| Route Handler (`app/**/route.ts`) | Integration (node + MSW): status, body, cookies, each error code |
| Server Action (`"use server"`) | Integration (node + MSW): branches + API contract |
| Feature component with state/events (`"use client"`) | Unit (jsdom): behavior per state; mock the Server Action module |
| Feature component that fetches a Route Handler | Integration (jsdom + MSW on the BFF route) |
| Presentational feature component | None |
| `ui/` primitive with behavior (`loading`, `asChild`, `required`) | Unit (jsdom): the behavior only |
| `ui/` primitive that only styles | None |
| `lib/` pure function with branching | Unit |
| `lib/` function that calls the API | Integration (node + MSW) |
| Configured lib (`cn` class groups) | Unit with the real lib |
| Hook (`use-*.ts`) with logic | Unit (`renderHook`) |
| Sync page with branching | Unit |
| `async` page / Server Component | Playwright (+ integration of its `lib/` data function) |
| New user flow | Playwright: happy path + critical error path |
| `proxy.ts` | Unit (`next/experimental/testing/server`) + Playwright redirect |
| New API endpoint used | Default handler in `mocks/handlers.ts`, typed with `paths` |

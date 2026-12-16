---
kind: task
name: task-openapi-spec-detail
sources_mtime:
  docs/decisions/technical-decisions-openapi-spec-detail.md: "2026-12-16 09:18:37.761420861 -0300"
  docs/decisions/technical-decisions-auth-backend.md: "2026-12-16 08:59:19.717946461 -0300"
  docs/decisions/technical-decisions-openapi-docs-nestjs.md: "2026-12-16 08:23:09.581673066 -0300"
  docs/phases/phase-02-auth-backend/context.md: "2026-12-16 07:54:25.004059108 -0300"
  docs/tasks/task-openapi-spec-detail/library-refs.md: "2026-12-16 09:19:23.684482604 -0300"
  .claude/skills/testing-guide-nestjs-project/SKILL.md: "2026-12-14 08:04:47.383478584 -0300"
---

# task-openapi-spec-detail — Context

## Scope

> Completar o nível de detalhe do openapi.json exportado pelo nestjs-project (auth-backend/TD-28, Revision 2026-12-16): códigos de erro tipados por resposta, cookie refresh_token nos endpoints de refresh e logout, headers Set-Cookie e Retry-After; regerar openapi.json mantendo o teste de drift e os tipos do next-frontend em sincronia. GET / (Hello World do scaffold) fora de escopo.

## Decisions Index

| Ref | Source | Scope | Topic | Status | Decision | Libraries |
|-----|--------|-------|-------|--------|----------|-----------|
| openapi-spec-detail/TD-01 | ad-hoc | Cross-layer | Error Contract Typing — How Error Codes Appear in the OpenA… | decided | B — Per-response `error` enum, derived from the exception classes | @nestjs/swagger |
| openapi-spec-detail/TD-02 | ad-hoc | Cross-layer | Refresh Cookie Contract — How `refresh_token` Is Modeled i… | decided | A — Cookie security scheme (`addCookieAuth` + `@ApiCookieAuth`) | @nestjs/swagger |

_Source files:_

- openapi-spec-detail — `docs/decisions/technical-decisions-openapi-spec-detail.md` (scope_type: ad-hoc, related_phases: [2])

## Decisions Detail

### openapi-spec-detail/TD-01

**Recommendation:** TD-07's goal is a code the frontend can switch on, and openapi-fetch already types each call's `error` as the union of that operation's error responses. Only a per-response enum turns that into a per-endpoint, exhaustively-checked switch in `next-frontend/`. Deriving the values from the exception classes' `code` removes the duplicated strings that A and C keep. The cost is one decorator in `src/common/openapi/`. The remaining risk, an exception left out of an endpoint's list, is the same one the current `description` text has today.
**Libraries:** @nestjs/swagger

### openapi-spec-detail/TD-02

**Recommendation:** It documents the cookie as a credential, the same way the API already documents its bearer token. It is the only option that keeps the generated `openapi-fetch` calls honest: B and C type a `params.cookie` field the frontend can neither fill nor have sent. A needs `addCookieAuth`, one decorator on each of the two handlers, and nothing in `next-frontend/` beyond regenerating the types.
**Libraries:** @nestjs/swagger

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

### openapi-docs-nestjs/TD-01

**Recommendation:** it turns the existing `openapi.json` into a compile-time contract for `next-frontend/` without adding runtime generated code or making Nest's `operationId` naming part of the frontend API, and the native `fetch` underneath keeps Next 16 Server Components / Server Actions as the data-fetching path; B or C only pay off if named functions, generated hooks or MSW mocks become a real need.
**Libraries:** openapi-typescript, openapi-fetch

### openapi-docs-nestjs/TD-02

**Recommendation:** it keeps `next-frontend/` buildable on its own (leaving the Compose-location decision in `project-setup/TD-05` open) while making frontend drift a failing Definition-of-Done check, the same guarantee the backend already has through `test/openapi.e2e-spec.ts`.
**Libraries:** —

## Inherited Conventions

_No conventions inherited._

## Inherited Deferred Capabilities

_No inherited deferred capabilities._

## UI Inventory

_Frontend-runtime only — no screen inventory needed for this phase.
Run /screen-inventory openapi-spec-detail if a UI surface is added in a future revision._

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

_No testing guide available — layer requirements deferred to implementation._

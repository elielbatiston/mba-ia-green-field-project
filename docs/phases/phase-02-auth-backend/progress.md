# Phase 02 — Account Registration, Login and Session Management — Progress

**Status:** completed
**SIs:** 17/17 completed

### SI-02.1 — Error contract and global HTTP setup
- **Status:** completed
- **Tests:** passing — 10 unit (3 suites); 5 e2e (error-format, health); tsc clean; lint 0 errors
- **Observations:** (1) added `src/health/terminus-exception.filter.ts` and moved `health.e2e-spec.ts` to `createE2eApp` so the Terminus-body criterion holds; (2) non-HttpException client errors from body parsing (e.g. 413 payload too large) become 500 under the catch-all, as the plan specifies it; (3) pre-existing `no-floating-promises` warning in `main.ts`; (4) `.claude/rules/nestjs-controllers.md` (global APP_GUARD + `@Public()`, mandatory Swagger, `auth-jwt.md` that does not exist) conflicted with this plan — resolved on 2026-12-11: Swagger added to the plan (SI-02.16, TD-28), rule's authentication section aligned with the plan

### SI-02.16 — OpenAPI documentation foundation
- **Status:** completed
- **Tests:** passing — 6 e2e (openapi); full e2e 12 passing (4 suites); `openapi:export` verified; tsc clean; lint 0 errors
- **Observations:** (1) `/health` 200/503 are documented by terminus' `@HealthCheck()` itself, so no explicit `@ApiResponse` was added there; (2) `openapi:export` runs in Nest preview mode (changed in the `/simplify` pass), so it needs no database and runs no migrations; (3) Jest reports "did not exit" on the full e2e run — `app.e2e-spec.ts` never closes the app, already covered by SI-02.14; (4) `npm install` reports audit vulnerabilities, not reviewed

### SI-02.2 — Transactional email infrastructure
- **Status:** completed
- **Tests:** passing — 9 unit/integration (3 suites); full e2e 12 passing; build copies the `.hbs` templates; startup without `MAIL_HOST` exits 1; tsc clean; lint 0 errors
- **Observations:** (1) `MailModule` is not imported by the app yet — SI-02.17 imports it into `AuthModule`; (2) email subjects and bodies are in English, like the API messages (the plan does not set a language); (3) Jest does not type-check these decorated signatures (an `import type` error only showed in `tsc`); (4) `npm audit` reports 22 vulnerabilities (21 moderate, 1 high), not reviewed

### SI-02.3 — User entity and users service
- **Status:** completed
- **Tests:** passing — 19 unit/integration (6 suites); full suite 44 unit/integration and 12 e2e; tsc clean; lint 0 errors; `migration:run` applied to the dev database
- **Observations:** (1) `UsersService` lookups expect an already normalized email (the plan normalizes in the DTOs); (2) `installExtensions: false` was added next to `uuidExtension: 'pgcrypto'` (`gen_random_uuid()` is built into PostgreSQL 17), so a future extension such as `citext` must be created in a migration; (3) in tests, `repository.insert()` writes the generated id back into the object passed to it

### SI-02.4 — Channel entity and handle generation
- **Status:** completed
- **Tests:** passing — 14 unit/integration (5 suites); full suite 58 unit/integration and 12 e2e; tsc clean; lint 0 errors; build ok; `migration:run` applied to the dev database
- **Observations:** (1) the lazy `User.channel` relation means a module that registers `User` also needs `Channel` registered — `users.module.integration.spec.ts` now loads `testEntities`; (2) the unique constraint on `channels.user_id` has TypeORM's generated name (`REL_…`), the plan only names `UQ_channels_handle`

### SI-02.5 — Password hashing and email action tokens
- **Status:** completed
- **Tests:** passing — 4 new suites (unit and integration) plus `env.spec.ts`; full suite 75 unit/integration (24 suites) and 12 e2e; tsc clean; lint 0 errors; build ok; `migration:run` applied to the dev database
- **Observations:** (1) from the `/simplify` pass: `MailService` hardcodes "24 hours" / "1 hour", so the email text does not follow the token TTLs, which are now configurable; (2) two concurrent `issue` calls for the same user and type can both leave a usable token — the callers (SI-02.9 resend, SI-02.12 forgot password) would need `UsersService.lockById` in their transaction to prevent it

### SI-02.6 — JWT access tokens and authentication guard
- **Status:** completed
- **Tests:** passing — 3 new unit suites plus `env.spec.ts`; full suite 89 unit/integration (27 suites) and 12 e2e; tsc clean; lint 0 errors; build ok; boot fails with exit 1 for a short or equal secret
- **Observations:** (1) fixed in `env.ts`: a failed validation logged every env value, secrets included, because Nest prints Joi's error object — it now throws a plain `Error` with the message only; (2) `JwtAuthModule` is not imported by the app yet — its first consumers are the next auth SIs; (3) `.env.example` ships placeholder JWT secrets that pass validation, so production must override them (nothing rejects the placeholders)

### SI-02.7 — Refresh token rotation store
- **Status:** completed
- **Tests:** passing — unit, integration and entity specs (the service integration spec repeated 8 times); full suite 108 unit/integration (30 suites) and 12 e2e; tsc clean; lint 0 errors; build ok; no pending schema diff
- **Observations:** (1) the refresh secret is passed as a string on each call, because the per-call `secret` option of `@nestjs/jwt` does not accept a `KeyObject`; (2) the test for `revokeAllForUser` concurrent with `rotate` does not force which of the two takes the user lock first; (3) from the `/simplify` pass: `replaced_by_id` has no index, so each deleted token row makes Postgres scan `refresh_tokens` for the `ON DELETE SET NULL` — relevant to the bulk cleanup of SI-02.14; the Data Model does not list that index

### SI-02.17 — Asynchronous auth email dispatch
- **Status:** completed
- **Tests:** passing — listener unit spec with the real `EventEmitterModule`; full suite 112 unit/integration (31 suites) and 12 e2e; tsc clean; lint 0 errors; build ok
- **Observations:** (1) the failure warning carries the user id and the error code, not the error message, which can quote the recipient address; (2) with `{ async: true }`, `emitAsync` resolves before the handler ends, so tests of later SIs must wait for the email (`waitForMessageTo`); (3) delivery from a published event to Mailpit is not covered by one test here: the listener spec mocks `MailService`, whose delivery is covered by SI-02.2; (4) dispatch is in memory with no retry, so a send in flight is lost if the process stops

### SI-02.8 — Registration
- **Status:** completed
- **Tests:** passing — unit, integration and e2e of this SI; full suite 120 unit/integration (33 suites) and 18 e2e; tsc clean; lint 0 errors; build ok
- **Observations:** (1) deviation from the plan, applied in the `/simplify` pass: the password is hashed once before the transaction, not as its step 1, so Argon2 does not run while a DB connection is held nor again on each handle retry; (2) `openapi.json` was re-exported to include `POST /auth/register`; (3) the 429 `@ApiResponse` comes with SI-02.13; (4) SI-02.9 needs the same email trim/lowercase as `RegisterDto`: share the transform only, keeping `@IsEmail`/`@MaxLength` on each field so the Swagger plugin still reads them

### SI-02.9 — Email confirmation and resend
- **Status:** completed
- **Tests:** passing — unit, integration and e2e of this SI; full suite 127 unit/integration (35 suites) and 24 e2e; tsc clean; lint 0 errors; build ok
- **Observations:** (1) the email trim/lowercase is now `@NormalizeEmail()` (`src/auth/dto/`), used by `RegisterDto` and `ResendConfirmationDto`; login and forgot-password should use it; (2) concurrent resends for one user can still leave two usable tokens (see SI-02.5); `UsersService.lockById` was not used because `confirm` locks the token row before the user row, so locking the user first in `resend` could deadlock; a per-user advisory lock inside `ActionTokensService.issue` would avoid both; (3) in `openapi.json` the Swagger plugin gives `ConfirmEmailDto.token` the pattern `^(0x|0h)?[0-9A-F]+$`, which looks uppercase-only while real tokens are lowercase (the API accepts them); (4) the 429 `@ApiResponse` comes with SI-02.13

### SI-02.10 — Login, refresh and logout
- **Status:** completed
- **Tests:** passing — unit and e2e of this SI; full suite 134 unit/integration (37 suites) and 34 e2e; tsc clean; lint 0 errors; build ok
- **Observations:** (1) the cookie helper is the injectable `RefreshCookie`, with a small unit spec (`refresh-cookie.spec.ts`) beyond the plan's test list, because `Secure` in production is not reachable from e2e; (2) for SI-02.12: a login that verified the old password while a reset commits can still insert a session after `revokeAllForUser`, since `login` takes no user lock; (3) a rejected refresh leaves the cookie in place (the plan asks for no clearing); (4) context7 shows `httpAdapter.setCookie`, which the installed NestJS 11 does not have, so `res.cookie` was used as planned; (5) the 429 `@ApiResponse` comes with SI-02.13; (6) SI-02.12 should use `PASSWORD_MIN_LENGTH`/`PASSWORD_MAX_LENGTH` from `auth.constants.ts` and `leaveGraceWindow` lives in `test/utils/`

### SI-02.11 — Current user endpoint
- **Status:** completed
- **Tests:** passing — tests of this SI; full suite 134 unit/integration (37 suites) and 39 e2e; tsc clean; lint 0 errors; build ok
- **Observations:** (1) `getProfile` returns `UserResponseDto`; a missing user is 401, while a user without a channel (impossible unless data is corrupted) is a 500; (2) `refresh-tokens.service.integration.spec.ts` also needed a `ChannelsService` provider (not in the plan's test list); (3) `openapi.json` has a larger diff than the new route because the schemas changed order

### SI-02.12 — Password recovery
- **Status:** completed
- **Tests:** passing — unit, integration and e2e of this SI; full suite 145 unit/integration (40 suites) and 48 e2e; tsc clean; lint 0 errors; build ok; both concurrency tests fail without their fix
- **Observations:** (1) added beyond the plan, at the user's request: `login` issues the refresh token in a transaction that locks the user row only if the password hash is unchanged (`UsersService.lockById` with the expected `passwordHash`), which closes SI-02.10 observation (2); (2) also beyond the plan: `ActionTokensService.issue` takes a transaction advisory lock per user and type, so its `manager` must belong to a transaction; this closes SI-02.5 observation (2) and SI-02.9 observation (2); (3) `session.service.integration.spec.ts` is new and `session.service.spec.ts` was adapted to the login transaction; (4) the password is hashed inside the reset transaction, as planned, so an unusable token costs no Argon2 run; (5) the 429 `@ApiResponse` comes with SI-02.13

### SI-02.13 — Rate limiting on auth endpoints
- **Status:** completed
- **Tests:** passing — module integration and throttling e2e (5); full suite 146 unit/integration (40 suites) and 53 e2e; tsc clean; lint 0 errors; build ok
- **Observations:** (1) the 429 `@ApiResponse` is declared once on `AuthController`, and `openapi.json` lists it on all 8 `/auth/*` routes; (2) the e2e also covers `forgot-password` and `resend-confirmation`, and `env.spec.ts` covers `THROTTLE_LIMIT=abc` (neither is in the plan's test list); (3) limits are per IP and `trust proxy` is not set, so behind a reverse proxy or a frontend server every client would share one counter (separate task before deploying); (4) counters live in memory, per instance (TD-21)

### SI-02.14 — Expired token cleanup job
- **Status:** completed
- **Tests:** passing — cleanup integration spec (2) and app e2e (2); full suite 148 unit/integration (41 suites) and 54 e2e (10 suites), no "Jest did not exit" warning; tsc clean; lint 0 errors; build ok; `openapi.json` unchanged
- **Observations:** (1) `ActionTokensService` now injects `DataSource`, so its integration spec provides it; (2) the `replaced_by_id` index noted in SI-02.7 was added afterwards at the user's request, with the `AddRefreshTokenReplacedByIndex` migration and the Data Model line; (3) the job runs at 03:00 server time in every instance; with several instances each runs the same idempotent delete

### SI-02.15 — Documentation alignment
- **Status:** completed
- **Tests:** passing — OpenAPI e2e (18); full suite 148 unit/integration (41 suites) and 66 e2e (10 suites), also from a clean clone; tsc clean; lint 0 errors; build ok; `openapi.json` unchanged; manual smoke sequence run against the dev server, ending with `GET /users/me` 200
- **Observations:** (1) e2e now runs the Swagger CLI plugin (`test/swagger-transformer.js`), and the spec fails when the committed `openapi.json` differs from `/docs-json`; (2) `.env.example` already listed every variable, so it didn't change; (3) the first smoke run failed because step 2 read the newest email before the confirmation one had arrived; it now filters by recipient and retries for up to 10 s, and that version passed against the server; (4) the run left the `smoke@example.com` user in the dev database

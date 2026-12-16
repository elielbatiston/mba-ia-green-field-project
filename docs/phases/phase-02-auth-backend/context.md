---
kind: phase
name: phase-02-auth-backend
sources_mtime:
  docs/project-plan.md: "2026-12-07 13:03:00.334397729 -0300"
  docs/decisions/technical-decisions-auth-backend.md: "2026-12-16 07:33:00.737091427 -0300"
  docs/phases/phase-01-project-setup/context.md: "2026-12-16 07:37:57.668132523 -0300"
  docs/phases/phase-02-auth-backend/library-refs.md: "2026-12-16 07:37:12.559461392 -0300"
  .claude/skills/testing-guide-nestjs-project/SKILL.md: "2026-12-14 08:04:47.383478584 -0300"
---

# phase-02-auth-backend — Context

## Scope

**Phase name:** Cadastro, Login e Gerenciamento de Conta
**Capabilities** (literal, `docs/project-plan.md` — slice `covers_capabilities`):

- Serviço de envio de e-mails transacionais
- Cadastro de usuário com e-mail e senha
- Criação automática do canal do usuário a partir do prefixo do e-mail
- Confirmação de conta via e-mail com link de ativação
- Login e controle de sessão do usuário
- Logout
- Recuperação de senha: solicitação via e-mail → link com token → redefinição

**Out of scope:** _Not specified._
**Deliverables:** fluxo completo de cadastro → confirmação → login → recuperação de senha funcionando. Canal criado automaticamente para cada usuário.
**Affected subprojects:** _None explicitly mentioned in the phase body. No subproject paths or `Subprojetos:` line appear in it._
**Deferred subprojects:** _None._
**Sequencing notes:** "> Depende de: Fase 01"

**Neighbors (for boundary detection only):**

- **Phase 01:** Configuração Base do Projeto. "Preparação de toda a fundação do projeto: repositório, ambiente de desenvolvimento, projetos Next.js e Nest.js, banco de dados PostgreSQL e serviços auxiliares."
- **Phase 03:** Upload e Processamento de Vídeos. "> Depende de: Fase 01, Fase 02"

## Decisions Index

| Ref | Source | Scope | Topic | Status | Decision | Libraries |
|-----|--------|-------|-------|--------|----------|-----------|
| auth-backend/TD-01 | phase | Backend | Password Hashing Algorithm | decided | B (Argon2id) | argon2 |
| auth-backend/TD-02 | phase | Backend | Auth Library Approach | decided | B (Custom guards with @nestjs/jwt only) | @nestjs/jwt |
| auth-backend/TD-03 | phase | Backend | Refresh Token Strategy | decided | A (Refresh Token Rotation) | — |
|     └─ Last revision: 2026-12-11 — A 10-second grace period applies after all | | | | | | |
| auth-backend/TD-04 | phase | Backend | Email Confirmation & Password Reset Tokens | decided | B (Random Opaque Tokens in Database) | — |
| auth-backend/TD-05 | phase | Backend | Email Sending Infrastructure | decided | A (@nestjs-modules/mailer) | @nestjs-modules/mailer, nodemailer, handlebars |
| auth-backend/TD-06 | phase | Backend | Request Validation Library | decided | A (class-validator + class-transformer) | class-validator, class-transformer |
| auth-backend/TD-07 | phase | Cross-layer | Error Response Standardization | decided | A (Custom Domain Exception Filter) | — |
|     └─ Last revision: 2026-12-10 — Framework `HttpException`s and unknown errors are also normalized to… | | | | | | |
| auth-backend/TD-08 | phase | Backend | Rate Limiting Strategy | decided | A (@nestjs/throttler) | @nestjs/throttler |
|     └─ Last revision: 2026-12-10 — `ThrottlerGuard` is applied with `@UseGuards` on `AuthController` instead… | | | | | | |
| auth-backend/TD-09 | phase | Backend | Refresh Token Format | decided | A (JWT) | @nestjs/jwt |
| auth-backend/TD-10 | phase | Backend | Nickname Generation from Email Prefix | decided | A (allowlist + random fallback) | — |
| auth-backend/TD-11 | phase | Cross-layer | Token Transport | decided | A (body access token + HttpOnly refresh cookie) | cookie-parser |
| auth-backend/TD-12 | phase | Backend | Token Lifetimes | decided | A (900s access / 604800s refresh) | — |
| auth-backend/TD-13 | phase | Backend | Refresh Reuse Scope and Concurrency | superseded-by auth-backend/TD-29 | — | — |
| auth-backend/TD-14 | phase | Backend | Logout Scope | decided | B (revoke all user refresh tokens) | — |
| auth-backend/TD-15 | phase | Cross-layer | Email Link Target | decided | A (APP_FRONTEND_URL links) | — |
| auth-backend/TD-16 | phase | Backend | Login With Unconfirmed Email and Resend | decided | A (403 EMAIL_NOT_CONFIRMED + resend endpoint) | — |
| auth-backend/TD-17 | phase | Backend | Registration Failure Path | decided | A (single transaction, send after commit) | @nestjs/event-emitter |
|     └─ Last revision: 2026-12-11 — The email is sent by an `@nestjs/event-emitter@^3.1.0` listener that receives… | | | | | | |
| auth-backend/TD-18 | phase | Backend | Duplicate Email and Normalization | decided | A (409 EMAIL_ALREADY_EXISTS, trim+lowercase) | — |
| auth-backend/TD-19 | phase | Backend | Email Token Lifetimes and Reset Side Effects | decided | A (24h / 1h) | — |
| auth-backend/TD-20 | phase | Backend | Password Policy | decided | A (8–128 chars, no composition rules) | — |
| auth-backend/TD-21 | phase | Backend | Rate Limit Values | decided | A (10/60s default, 5/60s strict) | — |
| auth-backend/TD-22 | phase | Backend | Channel Handle Collisions | decided | A (base + up to 4 random suffixes) | — |
| auth-backend/TD-23 | phase | Cross-layer | Uniform Error Shape | decided | A (four filters, uniform shape) | — |
| auth-backend/TD-24 | phase | Backend | Expired Token Cleanup | decided | B (daily @nestjs/schedule cron) | @nestjs/schedule |
| auth-backend/TD-25 | phase | Backend | Protected Profile Endpoint | decided | A (GET /users/me) | — |
| auth-backend/TD-26 | phase | Backend | CommonJS-Compatible Library Majors | decided | A | @nestjs/jwt, @nestjs/schedule, nodemailer |
| auth-backend/TD-27 | phase | Backend | Separate JWT Signing Secrets | decided | A | — |
| auth-backend/TD-28 | phase | Cross-layer | API Documentation (OpenAPI) | decided | A | @nestjs/swagger |
| auth-backend/TD-29 | phase | Backend | Refresh Reuse Grace Window | decided | B (10 seconds) | — |

_Source files:_

- auth-backend — `docs/decisions/technical-decisions-auth-backend.md` (scope_type: phase, related_phases: [2])

## Capability Coverage

| Capability (from project-plan.md) | Covered by |
|-----------------------------------|------------|
| Serviço de envio de e-mails transacionais | auth-backend/TD-05, auth-backend/TD-17, auth-backend/TD-26 |
| Cadastro de usuário com e-mail e senha | auth-backend/TD-01, auth-backend/TD-06, auth-backend/TD-07, auth-backend/TD-17, auth-backend/TD-18, auth-backend/TD-20, auth-backend/TD-23, auth-backend/TD-28 |
| Criação automática do canal do usuário a partir do prefixo do e-mail | auth-backend/TD-10, auth-backend/TD-17, auth-backend/TD-22 |
| Confirmação de conta via e-mail com link de ativação | auth-backend/TD-04, auth-backend/TD-15, auth-backend/TD-16, auth-backend/TD-19, auth-backend/TD-21, auth-backend/TD-24, auth-backend/TD-28 |
| Login e controle de sessão do usuário | auth-backend/TD-02, auth-backend/TD-03, auth-backend/TD-06, auth-backend/TD-07, auth-backend/TD-08, auth-backend/TD-09, auth-backend/TD-11, auth-backend/TD-12, auth-backend/TD-16, auth-backend/TD-21, auth-backend/TD-23, auth-backend/TD-24, auth-backend/TD-25, auth-backend/TD-26, auth-backend/TD-27, auth-backend/TD-28, auth-backend/TD-29 |
| Logout | auth-backend/TD-14, auth-backend/TD-28 |
| Recuperação de senha: solicitação via e-mail → link com token → redefinição | auth-backend/TD-04, auth-backend/TD-06, auth-backend/TD-07, auth-backend/TD-15, auth-backend/TD-19, auth-backend/TD-20, auth-backend/TD-21, auth-backend/TD-23, auth-backend/TD-24, auth-backend/TD-28 |

## Decisions Detail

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

## Inherited Decisions Detail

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

## Inherited Conventions

_No conventions inherited._

## Inherited Deferred Capabilities

_No inherited deferred capabilities._

## UI Inventory

_No screen inventory — UI↔API sync deferred. Run /screen-inventory auth-backend and then rerun /plan-context auth-backend to activate UI checks._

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

# Phase 02 — Account Registration, Login and Session Management

## Objective

Deliver the `nestjs-project` account lifecycle: registration with automatic channel creation, email confirmation, login with refresh-token rotation, logout, password recovery, rate limiting and a uniform error contract, all verifiable through HTTP and Mailpit.

**Scope note:** the frontend screens (`Telas de cadastro, login, confirmação de conta e recuperação de senha`) are deferred until `next-frontend/` exists (decisions doc, "Subprojects in scope"). Email links point to frontend routes (TD-15). In this phase the flows are exercised by reading the token from the Mailpit message.

**Configuration convention:** every new namespace (`mail`, `jwt`, `auth`, `throttle`) follows the four steps in `nestjs-project/CLAUDE.md` → "Configuration":
1. Create a `<module>/<name>.env.ts` Joi fragment.
2. Compose it in `src/config/env.ts`.
3. Map it in `<module>/<name>.config.ts` with `registerAs`, reading from `getEnv()`.
4. Register it with `ConfigModule.forFeature()` and add its block to `.env.example`.

The SIs below say "add the `x` namespace" to mean these four steps. A new **required** variable also goes into the local (gitignored) `.env` and into `validSource` of `src/config/env.spec.ts`.

**API documentation convention:** every endpoint is documented as defined in `.claude/rules/nestjs-controllers.md` and `.claude/rules/nestjs-dtos.md` (TD-28). The SIs below say "document in OpenAPI" to mean:
- `@ApiTags` on the controller and `@ApiOperation({ summary, description })` on each handler;
- one `@ApiResponse` for the success status and one for each error status listed in API Contracts, with error bodies referencing `ApiErrorEnvelope` through `getSchemaPath` and no schema on 204;
- `@ApiBearerAuth('access-token')` on handlers guarded by `JwtAuthGuard`, and only on them;
- request DTOs rely on the Swagger CLI plugin (no manual `@ApiProperty`); response DTOs declare `@ApiProperty` on every field, with `required: false, nullable: true` on nullable ones, as the DTO rule says. The API still sends those fields as `null`, never omitted.

---

## Step Implementations

### SI-02.1 — Error contract and global HTTP setup

**Description:** Define the domain exception base and the filters that turn every error into `{ statusCode, error, message }`, and centralize the global HTTP setup so `main.ts` and E2E tests share it.

**Technical actions:**
- Install `class-validator@^0.15.1`, `class-transformer@^0.5.1`, `cookie-parser@^1.4.7`, and `@types/cookie-parser@^1.4.7` as a dev dependency (NestJS 11 compatible).
- Create `src/common/errors/domain.exception.ts`: an abstract `DomainException` that carries `code` (SCREAMING_SNAKE_CASE), `httpStatus`, `message` and optional response `headers`. Each catalog entry becomes a subclass colocated with its owning module (e.g. `src/users/users.errors.ts`).
- Create three filters in `src/common/filters/`:
  - `DomainExceptionFilter` (`@Catch(DomainException)`) maps to `{ statusCode: httpStatus, error: code, message }`.
  - `HttpExceptionFilter` (`@Catch(HttpException)`) maps to `{ statusCode, error: <status name in SCREAMING_SNAKE_CASE, e.g. NOT_FOUND, TOO_MANY_REQUESTS>, message }`. It keeps the array `message` of a `ValidationException`.
  - `AllExceptionsFilter` (`@Catch()`, uses `HttpAdapterHost`) maps to 500 `{ error: 'INTERNAL_ERROR', message: 'Internal server error' }` and logs the original error with `Logger`, without leaking it.
  - The domain and HTTP filters apply the exception's `headers`. On every 401 they set `WWW-Authenticate: Bearer` unless the exception supplies its own value (RFC 9110 §15.5.2).
- Create `src/app.setup.ts` exporting `configureApp(app)`. It:
  - applies `cookieParser()`;
  - applies a global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, exceptionFactory })`, whose `exceptionFactory` throws a `ValidationException` (extends `BadRequestException`) with body `{ statusCode: 400, error: 'VALIDATION_ERROR', message: string[] }`;
  - registers `useGlobalFilters(AllExceptionsFilter, HttpExceptionFilter, DomainExceptionFilter)`, with the catch-all declared first so the type-specific filters win.
- Make `main.ts` call `configureApp(app)` before `listen`. Create `test/utils/create-e2e-app.ts`, which compiles `AppModule` (with optional `overrideProvider` hooks), applies `configureApp` and returns the initialized app.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/common/filters/domain-exception.filter.spec.ts | Unit | domain exception mapped to its status, code and message; exception headers applied; 401 gets `WWW-Authenticate: Bearer` by default |
| src/common/filters/http-exception.filter.spec.ts | Unit | 404/401/429 mapped to status-derived codes; validation message array preserved; 401 gets `WWW-Authenticate: Bearer` |
| src/common/filters/all-exceptions.filter.spec.ts | Unit | unknown error becomes 500 `INTERNAL_ERROR`; original message not exposed |
| test/error-format.e2e-spec.ts | E2E | unknown route returns the uniform 404 shape through `configureApp` |

**Dependencies:** None

**Acceptance criteria:**
- `GET /does-not-exist` returns 404 with `{ statusCode: 404, error: "NOT_FOUND", message }`
- An unhandled non-HTTP error thrown by a handler returns 500 with `{ statusCode: 500, error: "INTERNAL_ERROR", message: "Internal server error" }`, and the original error text isn't in the response body
- A request body with an undeclared property returns 400 with `error: "VALIDATION_ERROR"` and `message` as an array of strings
- `GET /health` keeps returning its Terminus body (200/503), unaffected by the filters

---

### SI-02.16 — OpenAPI documentation foundation

_Added after SI-02.1 was implemented. It keeps the next free number so existing SI ids don't change; the Dependency Map gives its place in the order._

**Description:** Set up `@nestjs/swagger`, the shared error envelope and the `openapi.json` export, so every controller can document its operations (TD-28).

**Technical actions:**
- Install `@nestjs/swagger@^11.4.8` (last CommonJS major; v12 is ESM-only). Enable its CLI plugin in `nest-cli.json` (`compilerOptions.plugins`) with `classValidatorShim: true` and `introspectComments: true`.
- Create `src/common/openapi/api-error-envelope.dto.ts`: `ApiErrorEnvelope` with `statusCode`, `error` and `message` (`oneOf` string or string array), each with `@ApiProperty`.
- Create `src/common/openapi/openapi.ts`, which builds the document with `DocumentBuilder`, `addBearerAuth(…, 'access-token')` and `ApiErrorEnvelope` in `extraModels`. `configureApp` calls `SwaggerModule.setup('docs', …)` only when `nodeEnv !== 'production'`, serving the UI at `/docs` and the JSON at `/docs-json`.
- Create `src/common/openapi/export-openapi.ts` and the `openapi:export` npm script. The script runs `nest build` first, because the CLI plugin only applies to compiled output, then writes `nestjs-project/openapi.json` without listening on a port.
- Document the existing `AppController` and `HealthController` with `@ApiTags`, `@ApiOperation` and `@ApiResponse`. The 503 of `/health` is documented with the Terminus body, not the error envelope.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| test/openapi.e2e-spec.ts | E2E | `/docs-json` lists `/` and `/health`, the `access-token` bearer scheme and the `ApiErrorEnvelope` schema; `/docs` and `/docs-json` return 404 when `nodeEnv` is `production` |

**Dependencies:** SI-02.1

**Acceptance criteria:**
- Outside production, `GET /docs` returns the Swagger UI and `GET /docs-json` returns an OpenAPI document with an `access-token` bearer scheme
- With `NODE_ENV=production`, `GET /docs` and `GET /docs-json` return 404 with `NOT_FOUND`
- `npm run openapi:export` writes `openapi.json` listing `GET /health` with its 200 and 503 responses

---

### SI-02.2 — Transactional email infrastructure

**Description:** Provide a `MailModule` that sends templated confirmation and password-reset emails over SMTP (Mailpit in dev and test), with links built from the frontend base URL.

**Technical actions:**
- Install `@nestjs-modules/mailer@^4.0.0`, `nodemailer@^9.1.0` (last CommonJS major; v10 is ESM-only), `handlebars@^4.7.10`, and `@types/nodemailer` as a dev dependency.
- Add the `mail` namespace in `src/mail/`:
  - `MAIL_HOST` (required hostname; `mailpit` in `.env.example`);
  - `MAIL_PORT` (port, default 1025);
  - `MAIL_FROM` (required);
  - `MAIL_USER` and `MAIL_PASSWORD` (optional);
  - `MAIL_SECURE` (boolean, default false).
  Also add `APP_FRONTEND_URL` (required URI, e.g. `http://localhost:3001`) to the `app` fragment in `src/config/app.env.ts`.
- Create `src/mail/mail.module.ts` with `MailerModule.forRootAsync({ ...mailConfig.asProvider(), useFactory })`: SMTP transport from the namespace, `defaults.from`, `template.dir = join(__dirname, 'templates')`, `HandlebarsAdapter`, `options.strict: true`. Add `compilerOptions.assets: ["**/*.hbs"]` and `compilerOptions.watchAssets: true` (so `start:dev` copies template changes) to `nest-cli.json`.
- Create `src/mail/templates/email-confirmation.hbs` and `password-reset.hbs`. Then create `MailService`, which exposes `sendEmailConfirmation(to, rawToken)` and `sendPasswordReset(to, rawToken)`. Each builds its link (`${APP_FRONTEND_URL}/confirm-email?token=…`, `${APP_FRONTEND_URL}/reset-password?token=…`), states the link's validity (24h / 1h) and calls `MailerService.sendMail({ to, subject, template, context })`. Errors propagate to the caller.
- In `compose.yml`, add `mailpit` to `nestjs-api.depends_on`. Create `test/utils/mailpit.ts`, which uses Mailpit's REST API on port 8025 of the configured `MAIL_HOST` (no `process.env`). It exposes `clearMailbox()`, `waitForMessageTo(email)`, and `extractToken(message)`, which parses `token=` from the HTML body.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/mail/mail.module.spec.ts | Unit | module compiles with the `mail` namespace and `MailerModule.forRootAsync` |
| src/mail/mail.service.integration.spec.ts | Integration | both emails reach Mailpit with the right recipient, subject and a link carrying the raw token under `APP_FRONTEND_URL` |
| src/config/env.spec.ts | Unit | (updated) missing `APP_FRONTEND_URL`/`MAIL_HOST`/`MAIL_FROM` reported; `MAIL_PORT` defaults to 1025 |

**Dependencies:** None

**Acceptance criteria:**
- Calling `sendEmailConfirmation('a@b.com', 'abc')` delivers an email to `a@b.com` in Mailpit containing `${APP_FRONTEND_URL}/confirm-email?token=abc`
- Calling `sendPasswordReset('a@b.com', 'abc')` delivers an email containing `${APP_FRONTEND_URL}/reset-password?token=abc` and stating that the link expires in 1 hour
- Starting the app without `MAIL_HOST` exits non-zero with a validation error naming `MAIL_HOST`
- After `npm run build`, `dist/mail/templates/*.hbs` exist

---

### SI-02.3 — User entity and users service

**Description:** Persist users with a unique normalized email and a hidden password hash, and give other modules the user operations they need.

**Technical actions:**
- Create `src/users/user.entity.ts` (schema in Data Model → User) with a named unique constraint `UQ_users_email` and `passwordHash` marked `select: false`. Create `test/utils/test-entities.ts`, the array of every entity that test data sources pass to TypeORM; each SI that adds an entity appends it. Set `uuidExtension: 'pgcrypto'` in `src/database/typeorm-options.ts` so generated migrations use the built-in `gen_random_uuid()` (PostgreSQL 17).
- Generate the `CreateUsers` migration with `npm run migration:generate -- src/database/migrations/CreateUsers` and export it from the migrations barrel.
- Create `src/database/unique-violation.ts` exporting `isUniqueViolation(error, constraintName)`. It's true when the error is a TypeORM `QueryFailedError` whose `driverError.code === '23505'` and whose `driverError.constraint` matches.
- Create `UsersModule` (`TypeOrmModule.forFeature([User])`, exports `UsersService`) and import it into `AppModule`.
- Implement `UsersService`. Every write takes an optional `EntityManager` so callers can include it in their transaction:
  - `create(manager, { email, passwordHash })`;
  - `findById(id)`;
  - `findByEmail(email)`;
  - `findByEmailWithPassword(email)`, which uses `addSelect` on `passwordHash`;
  - `markEmailConfirmed(manager, userId)`, which sets `email_confirmed_at = now()` only when it is null;
  - `updatePasswordHash(manager, userId, hash)`;
  - `lockById(manager, userId)`, which locks the user row (`pessimistic_write`) until the caller's transaction ends.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/users/user.entity.integration.spec.ts | Integration | duplicate email rejected with `UQ_users_email`; `passwordHash` absent from default selects; timestamps defaulted |
| src/users/users.service.integration.spec.ts | Integration | lookups by email/id; `findByEmailWithPassword` returns the hash; `markEmailConfirmed` doesn't overwrite an existing timestamp; writes join the caller's transaction |
| src/database/unique-violation.spec.ts | Unit | true only for code 23505 with the matching constraint name |
| src/users/users.module.integration.spec.ts | Integration | module compiles with `TypeOrmModule.forFeature([User])` |
| src/database/database.integration.spec.ts | Integration | (updated) the public tables are exactly `migrations` plus the table of each entity in `test/utils/test-entities.ts`, replacing the `migrations`-only expectation |

**Dependencies:** None

**Acceptance criteria:**
- After `npm run migration:run`, the `users` table exists with a unique constraint `UQ_users_email`
- Inserting two users with the same email fails with a unique constraint violation on `UQ_users_email`
- Loading a user without an explicit select doesn't return the password hash
- `markEmailConfirmed` called twice keeps the first `email_confirmed_at` value

---

### SI-02.4 — Channel entity and handle generation

**Description:** Persist one channel per user and generate a unique, URL-safe handle from the email prefix (TD-10, TD-22).

**Technical actions:**
- Create `src/channels/channel.entity.ts` (schema in Data Model → Channel): a one-to-one owning relation to `User` (`user_id` unique, `ON DELETE CASCADE`) a named unique constraint `UQ_channels_handle`, and the lazy inverse `User.channel`. Generate the `CreateChannels` migration and add it to the barrel.
- Create the pure functions in `src/channels/channel-handle.ts`:
  - `buildBaseHandle(email)`: lowercase the prefix before `@`, strip everything outside `[a-z0-9_]`, truncate to 46 characters. When the result is empty, use `user_` + 8 random hex characters (`crypto.randomBytes`).
  - `withRandomSuffix(base)`: `base + '_' + 3` characters from `[a-z0-9]` via `crypto.randomInt`.
- Implement `ChannelsService.createForUser(manager, userId, email)`. It tries the base handle first, then up to 4 suffixed candidates, skipping candidates that already exist (lookup inside `manager`). It inserts the channel with `name = handle` and `description = null`, and throws `ChannelHandleUnavailableException` (`CHANNEL_HANDLE_UNAVAILABLE`) when all 5 candidates are taken. It also exposes `findByUserId(userId)`.
- Create `ChannelsModule` (`TypeOrmModule.forFeature([Channel])`, exports `ChannelsService`) and import it into `AppModule`. It doesn't import `UsersModule`; the entity-level relation is enough.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/channels/channel-handle.spec.ts | Unit | lowercasing, stripping, 46-char truncation, `user_<8 hex>` fallback, suffix format and the 50-char max |
| src/channels/channels.service.spec.ts | Unit | base handle free → used; base taken → suffixed; all 5 taken → `CHANNEL_HANDLE_UNAVAILABLE` |
| src/channels/channel.entity.integration.spec.ts | Integration | duplicate handle rejected (`UQ_channels_handle`); second channel for the same user rejected; deleting the user cascades |
| src/channels/channels.service.integration.spec.ts | Integration | channel inserted inside the caller's transaction and rolled back with it |
| src/channels/channels.module.integration.spec.ts | Integration | module compiles |

**Dependencies:** SI-02.1, SI-02.3

**Acceptance criteria:**
- Creating a channel for `John.Doe+tag@x.com` produces handle `johndoetag` with `name = "johndoetag"`
- Creating a channel for `ñ!@x.com` produces a handle matching `^user_[0-9a-f]{8}$`
- Creating a channel when `ana` already exists produces a handle matching `^ana_[a-z0-9]{3}$`
- A handle never exceeds 50 characters for any email prefix length
- A user can't own two channels: the second insert fails with a unique constraint violation

---

### SI-02.5 — Password hashing and email action tokens

**Description:** Hash passwords with Argon2id, and issue and consume single-use opaque tokens for email confirmation and password reset (TD-01, TD-04, TD-19).

**Technical actions:**
- Install `argon2@^0.45.0` (N-API prebuilds; no build tools needed in `node:25-slim`). Add the `auth` namespace in `src/auth/`: `AUTH_CONFIRMATION_TOKEN_TTL` (seconds, default 86400), `AUTH_RESET_TOKEN_TTL` (seconds, default 3600) and `AUTH_REFRESH_GRACE_TTL` (seconds, default 10; used by SI-02.7).
- Create `PasswordHasherService` in `src/auth/password-hasher.service.ts`:
  - `hash(plain)` calls `argon2.hash` with `type: argon2id`, `memoryCost: 19456`, `timeCost: 2`, `parallelism: 1` (OWASP minimum; constants in `src/auth/auth.constants.ts`).
  - `verify(hash, plain)` calls `argon2.verify`.
  - `verifyDummy(plain)` verifies against a dummy hash precomputed in `onModuleInit`, so login with an unknown email takes the same time.
- Create `src/auth/entities/user-action-token.entity.ts` (Data Model → UserActionToken) with a `type` enum (`email_confirmation`, `password_reset`), a unique `token_hash` marked `select: false`, and `created_at`/`updated_at`. Add the lazy inverse `User.actionTokens`. Generate the `CreateUserActionTokens` migration and add it to the barrel.
- Implement `ActionTokensService`:
  - `issue(manager, userId, type)` deletes the user's unused tokens of that type, generates `crypto.randomBytes(32)` as hex, stores its SHA-256 hex with `expires_at` from the `auth` namespace, and returns the raw token.
  - `consume(manager, rawToken, type)` runs one atomic `UPDATE … SET used_at = now() WHERE token_hash = $1 AND type = $2 AND used_at IS NULL AND expires_at > now() RETURNING user_id` (which also sets `updated_at = now()`), and returns the `userId` or `null`.
- Register these providers in a new `AuthModule` in `src/auth/auth.module.ts`, with `TypeOrmModule.forFeature([UserActionToken])`, and import it into `AppModule`.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/auth/password-hasher.service.spec.ts | Unit | real argon2: hash has `$argon2id$` prefix and `m=19456,t=2,p=1`; verify true/false; `verifyDummy` always false |
| src/auth/entities/user-action-token.entity.integration.spec.ts | Integration | unique `token_hash`; `token_hash` absent from default selects; timestamps defaulted; cascade delete with the user |
| src/auth/action-tokens.service.integration.spec.ts | Integration | only the hash is stored; issue deletes earlier unused tokens of the same type only; consume succeeds once; expired, used and wrong-type tokens return null; two concurrent consumes → exactly one wins |
| src/auth/auth.module.integration.spec.ts | Integration | module compiles with its `forFeature` and `auth` namespace |

**Dependencies:** SI-02.3

**Acceptance criteria:**
- A stored password hash starts with `$argon2id$v=19$m=19456,t=2,p=1$`
- The `user_action_tokens` table never contains a raw token, only its 64-character SHA-256 hex
- Issuing a second confirmation token for a user makes the first one unusable; an outstanding reset token is unaffected
- Consuming the same token twice, sequentially or concurrently, succeeds exactly once
- A confirmation token older than `AUTH_CONFIRMATION_TOKEN_TTL` can't be consumed

---

### SI-02.6 — JWT access tokens and authentication guard

**Description:** Sign and verify short-lived access JWTs and protect routes with a custom guard, without Passport (TD-02).

**Technical actions:**
- Install `@nestjs/jwt@^11.0.2` (last CommonJS major; v12 is ESM-only). Add the `jwt` namespace in `src/auth/jwt/`:
  - `JWT_ACCESS_SECRET` (required, at least 32 characters);
  - `JWT_REFRESH_SECRET` (required, at least 32 characters, must differ from the access secret via `Joi.invalid(Joi.ref('JWT_ACCESS_SECRET'))`);
  - `JWT_ACCESS_TTL` (seconds, default 900);
  - `JWT_REFRESH_TTL` (seconds, default 604800).
- Create `JwtAuthModule` in `src/auth/jwt/jwt-auth.module.ts`. It registers `JwtModule.registerAsync({ ...jwtConfig.asProvider(), useFactory })` with the access secret and TTL as defaults and exports `JwtModule`, `AccessTokenService` and `JwtAuthGuard`. It exists so `UsersModule` and `AuthModule` can both use the guard without a circular import.
- Implement `AccessTokenService`:
  - `sign(userId)` signs `{ sub, jti: randomUUID(), typ: 'access' }` with `signAsync`.
  - `verify(token)` calls `verifyAsync` and rejects any payload whose `typ` isn't `access`.
- Implement `JwtAuthGuard` (`CanActivate`). It reads `Authorization: Bearer <token>` and verifies it with `AccessTokenService`. It throws `InvalidAccessTokenException` (`INVALID_ACCESS_TOKEN`) when the header is missing or malformed or the token is expired or invalid, and otherwise sets `request.user = { id: sub }`. When a token was presented but failed verification, the exception carries `WWW-Authenticate: Bearer error="invalid_token"` (RFC 6750 §3); a missing or malformed header gets the plain `Bearer` default.
- Create the `@CurrentUser()` param decorator in `src/auth/jwt/current-user.decorator.ts` (`createParamDecorator`), which returns `request.user`.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/auth/jwt/access-token.service.spec.ts | Unit | real `JwtService` with test config: payload has `sub`, `jti` and `typ: access`; two tokens signed for the same user in the same second differ; `exp − iat` = 900; token signed with another secret rejected; a token with `typ: refresh` rejected |
| src/auth/jwt/jwt-auth.guard.spec.ts | Unit | missing header, non-Bearer scheme, expired token and garbage token → `INVALID_ACCESS_TOKEN`; expired and garbage tokens carry `error="invalid_token"`; valid token sets `request.user` |
| src/auth/jwt/jwt-auth.module.spec.ts | Unit | module compiles with `JwtModule.registerAsync` and the `jwt` namespace |
| src/config/env.spec.ts | Unit | (updated) `validSource` has both JWT secrets; short or equal secrets are reported |

**Dependencies:** SI-02.1

**Acceptance criteria:**
- An access token issued by the service expires 15 minutes after issue (`exp − iat = 900`)
- A token signed with `JWT_REFRESH_SECRET` is rejected by the guard with `INVALID_ACCESS_TOKEN`
- Starting the app with `JWT_REFRESH_SECRET` equal to `JWT_ACCESS_SECRET` exits non-zero with a validation error naming `JWT_REFRESH_SECRET`
- Starting the app with a `JWT_ACCESS_SECRET` shorter than 32 characters exits non-zero with a validation error naming it

---

### SI-02.7 — Refresh token rotation store

**Description:** Issue refresh JWTs backed by DB rows, rotate them on use, tolerate a repeated token for a short grace window, and detect reuse by revoking the token's family (TD-03, TD-09, TD-29).

**Technical actions:**
- Create `src/auth/entities/refresh-token.entity.ts` (Data Model → RefreshToken). `id` is the JWT `jti`; the entity also has `family_id`, `expires_at`, `revoked_at`, `created_at`/`updated_at` and a self-referencing `replaced_by_id`, with both sides of that relation (the inverse `replaces` is lazy). Add the lazy inverse `User.refreshTokens`. Generate the `CreateRefreshTokens` migration and add it to the barrel.
- Implement `RefreshTokensService.issue(manager, userId, familyId = randomUUID())`. It inserts a row and signs `{ sub, fam, jti, iat, typ: 'refresh' }` with `signAsync` using `JWT_REFRESH_SECRET` and `JWT_REFRESH_TTL` per call, setting `iat` explicitly so that `expires_at = iat + JWT_REFRESH_TTL`. It returns `{ token, expiresAt }`.
- Implement `RefreshTokensService.rotate(rawToken)`, which runs inside `dataSource.transaction`:
  1. Verify the JWT with the refresh secret and check `typ === 'refresh'`.
  2. Lock the user row with `UsersService.lockById(sub)`, then load the token row by `jti` with `lock: { mode: 'pessimistic_write' }`.
  3. If the row was already replaced (`replaced_by_id` not null) and its `revoked_at` is older than `AUTH_REFRESH_GRACE_TTL` (compared with the database clock), revoke every non-revoked token in the family and throw `TokenReuseDetectedException`.
  4. If it was replaced within the window, first check the family: when it has no active (non-revoked) token left (logout, reset or earlier reuse), throw `InvalidRefreshTokenException`. Otherwise look at the successor row. When it is still active, return `{ userId, token, expiresAt }` with the successor's JWT signed again (same `jti`, family and expiry), writing nothing. To keep the expiry, pass `iat = expires_at − JWT_REFRESH_TTL` with the same `expiresIn`; an `exp` in the payload would clash with the module's default `expiresIn`. When it was itself already rotated, handle it as reuse (step 3).
  5. If the token is missing, unverifiable, expired, or revoked without a replacement, throw `InvalidRefreshTokenException`.
  6. Otherwise, issue a new token in the same family, set `revoked_at` and `replaced_by_id` on the old row, and return `{ userId, token, expiresAt }`.
  The reuse revocation must commit even though the call throws: commit this transaction, then throw. Don't open a second transaction, which would deadlock on the user lock.
- Implement `revokeAllForUser(manager, userId)`, which locks the user row with `lockById` and then sets `revoked_at = now()` on all of the user's non-revoked rows; `manager` must belong to a transaction. Every revocation takes the user lock first, so a concurrent rotation can't leave its new token active. Every update to a token row, including rotation and family revocation, also sets `updated_at`.
- Register the entity and service in `AuthModule` and import `JwtAuthModule` and `UsersModule`.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/auth/refresh-tokens.service.spec.ts | Unit | branch mapping: bad signature, wrong `typ`, unknown `jti`, revoked-not-replaced → `INVALID_REFRESH_TOKEN`; replaced outside the window → `TOKEN_REUSE_DETECTED`; replaced within the window → `INVALID_REFRESH_TOKEN` if the family has no active token, else `TOKEN_REUSE_DETECTED` if the successor was already rotated, else the successor |
| src/auth/refresh-tokens.service.integration.spec.ts | Integration | rotation links old → new in the same family; reuse after the window (`revoked_at` moved back) revokes the whole family but not the user's other families; two concurrent `rotate` calls with the same token → both succeed with the same successor and only one row is added; `revokeAllForUser` revokes every family; `revokeAllForUser` running concurrently with `rotate` leaves no active token |
| src/auth/entities/refresh-token.entity.integration.spec.ts | Integration | cascade delete with the user; `replaced_by_id` FK enforced |

**Dependencies:** SI-02.3, SI-02.5, SI-02.6

**Acceptance criteria:**
- Rotating a valid refresh token returns a new token in the same family; the old row has `revoked_at` and `replaced_by_id` set
- Rotating an already-rotated token more than 10 seconds after its rotation fails with `TOKEN_REUSE_DETECTED`, and every token in that family is revoked while the user's other families stay active
- Rotating an already-rotated token within 10 seconds returns the token issued by that rotation (same `jti`), creates no new row and revokes nothing
- Two simultaneous rotations of the same token both succeed and return the same successor
- Within the 10 seconds, a token whose family has since been revoked fails with `INVALID_REFRESH_TOKEN`, even if its successor had already been rotated
- A refresh token's `exp` is 7 days after issue, and the DB `expires_at` matches it
- A logout or password reset that runs at the same time as a refresh leaves no active refresh token

---

### SI-02.17 — Asynchronous auth email dispatch

_Added during implementation. It keeps the next free number so existing SI ids don't change; the Dependency Map gives its place in the order._

**Description:** Send the auth emails from an event listener, so a mail failure is handled outside the request lifecycle and never changes the response (TD-17).

**Technical actions:**
- Install `@nestjs/event-emitter@^3.1.0` (last CommonJS major; v12 is ESM-only) and register `EventEmitterModule.forRoot()` in `AppModule`.
- Create the event names and payload classes in `src/auth/events/auth-mail.events.ts`: confirmation requested and password reset requested, each with `userId`, `email` and `rawToken`.
- Create `AuthMailListener` in `src/auth/events/auth-mail.listener.ts` with one `@OnEvent(…, { async: true })` handler per event, calling `MailService`. Each handler catches a send failure and logs it with `Logger.warn` (user id only, no token). Register it in `AuthModule` and import `MailModule`.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/auth/events/auth-mail.listener.spec.ts | Unit | each event calls the matching `MailService` method; a send failure is logged without the token and not rethrown |

**Dependencies:** SI-02.2, SI-02.5

**Acceptance criteria:**
- Publishing a confirmation or reset event delivers the matching email to the address in the event
- A failing SMTP server produces a warning log with the user id and no token, and no error reaches the publisher

---

### SI-02.8 — Registration

**Description:** `POST /auth/register` creates the user, their channel and a confirmation token atomically, then sends the confirmation email (TD-17, TD-18, TD-20, TD-22).

**Technical actions:**
- Create `RegisterDto` in `src/auth/dto/`:
  - `email`: `@Transform` trims and lowercases; `@IsEmail()`, `@MaxLength(254)`.
  - `password`: `@IsString()`, `@MinLength(8)`, `@MaxLength(128)`.
- Implement `RegistrationService.register(dto)`, which runs one `dataSource.transaction`:
  1. Hash the password.
  2. `UsersService.create`.
  3. `ChannelsService.createForUser`.
  4. `ActionTokensService.issue(email_confirmation)`.
  Map `isUniqueViolation(err, 'UQ_users_email')` to `EmailAlreadyExistsException`. On `isUniqueViolation(err, 'UQ_channels_handle')`, which happens when concurrent registrations race for a handle, retry the whole transaction up to 5 times.
- After commit, publish the confirmation-requested event (SI-02.17). The service doesn't wait for the email or catch its errors.
- Create `AuthController` (`@Controller('auth')`) with `POST /auth/register` → 201 with the `User` representation (API Contracts → Representations), the same shape `GET /users/me` returns, marked `@Header('Cache-Control', 'no-store')` because the body carries the user's email. Wire `AuthModule` imports: `UsersModule`, `ChannelsModule`, `JwtAuthModule`.
- Create the response DTOs `UserResponseDto` (`src/users/dto/`) and `ChannelResponseDto` (`src/channels/dto/`), and document `POST /auth/register` in OpenAPI.
- Add `test/utils/db-cleanup.ts`, which runs `TRUNCATE users, channels, user_action_tokens, refresh_tokens RESTART IDENTITY CASCADE` through the app's `DataSource` and is used in E2E `beforeEach`.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/auth/registration.service.spec.ts | Unit | email unique violation → `EMAIL_ALREADY_EXISTS`; handle unique violation retried then succeeds; the confirmation event is published only after commit |
| src/auth/registration.service.integration.spec.ts | Integration | user, channel and token committed together; a failure in channel creation leaves no user row; two concurrent registrations with the same email → one user, one channel |
| test/auth-register.e2e-spec.ts | E2E | 201 body shape + `Cache-Control: no-store`; 409 duplicate (case-insensitive); 400 validation wiring; confirmation email in Mailpit |
| src/auth/auth.module.integration.spec.ts | Integration | (updated) module compiles with all feature imports |

**Dependencies:** SI-02.1, SI-02.4, SI-02.5, SI-02.6, SI-02.7, SI-02.16, SI-02.17

**Acceptance criteria:**
- `POST /auth/register` with `{ email: "Ana@Mail.com ", password: "12345678" }` returns 201 with `{ id, email: "ana@mail.com", emailConfirmedAt: null, createdAt, channel: { id, handle: "ana", name: "ana", description: null } }` and `Cache-Control: no-store`
- `POST /auth/register` with an email that differs from an existing one only by case returns 409 with `EMAIL_ALREADY_EXISTS`
- `POST /auth/register` with a 7-character password returns 400 with `VALIDATION_ERROR`
- Registering a new user causes a confirmation email to be delivered to the registered address, containing a `${APP_FRONTEND_URL}/confirm-email?token=` link
- Registering while SMTP is unreachable still returns 201, and the user, channel and confirmation token are persisted
- Two simultaneous `POST /auth/register` with the same email return one 201 and one 409 `EMAIL_ALREADY_EXISTS`, leaving exactly one user and one channel
- Registration is atomic: if channel creation fails, no user row is persisted
- The response body never contains `passwordHash` or the confirmation token

---

### SI-02.9 — Email confirmation and resend

**Description:** Confirm an account from the emailed token, and resend a fresh confirmation without revealing whether an account exists (TD-15, TD-16, TD-19).

**Technical actions:**
- Create `ConfirmEmailDto` (`token`: `@IsHexadecimal()`, `@Length(64, 64)`) and `ResendConfirmationDto` (`email`: trimmed, lowercased, `@IsEmail()`).
- Implement `EmailConfirmationService.confirm(token)`: in one transaction, `ActionTokensService.consume(email_confirmation)` and then `UsersService.markEmailConfirmed`. Throw `InvalidOrExpiredTokenException` when consume returns null.
- Implement `EmailConfirmationService.resend(email)`. If the user exists and is unconfirmed, issue a new confirmation token (which invalidates the earlier ones) and publish the confirmation-requested event after commit. In every other case, do nothing. It always resolves without a value.
- Add `POST /auth/confirm-email` and `POST /auth/resend-confirmation` to `AuthController`, both with `@HttpCode(204)`.
- Document both endpoints in OpenAPI.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/auth/email-confirmation.service.spec.ts | Unit | resend branches: unknown email, already confirmed, unconfirmed → issue + publish event; confirm with a null consume → `INVALID_OR_EXPIRED_TOKEN` |
| src/auth/email-confirmation.service.integration.spec.ts | Integration | confirm sets `email_confirmed_at` and marks the token used in one transaction |
| test/auth-confirmation.e2e-spec.ts | E2E | register → token from Mailpit → confirm 204; reuse 400; resend 204 for unknown, confirmed and unconfirmed emails (only the last sends an email); 400 validation wiring |

**Dependencies:** SI-02.8

**Acceptance criteria:**
- `POST /auth/confirm-email` with the token from the registration email returns 204 with no response body; the user's `emailConfirmedAt` is set
- `POST /auth/confirm-email` with the same token a second time returns 400 with `INVALID_OR_EXPIRED_TOKEN`
- `POST /auth/confirm-email` with an expired token returns 400 with `INVALID_OR_EXPIRED_TOKEN`
- `POST /auth/resend-confirmation` with an unconfirmed user's email returns 204 and delivers a new confirmation email; the previous token no longer works
- `POST /auth/resend-confirmation` with an unknown or already-confirmed email returns 204 with no response body, and no email is sent (no enumeration)

---

### SI-02.10 — Login, refresh and logout

**Description:** Open sessions with email and password, keep them alive through refresh-cookie rotation, and end every session on logout (TD-11, TD-12, TD-14, TD-16, TD-29).

**Technical actions:**
- Create `LoginDto` (`email`: trimmed, lowercased, `@IsEmail()`; `password`: `@IsString()`, `@IsNotEmpty()`, `@MaxLength(128)`).
- Implement `SessionService.login(email, password)`:
  - Look up the user with `findByEmailWithPassword`.
  - If the user is unknown, call `verifyDummy` and throw `InvalidCredentialsException`.
  - If the password is wrong, throw `InvalidCredentialsException`.
  - If the password is right but the email is unconfirmed, throw `EmailNotConfirmedException`.
  - Otherwise, issue an access token and a refresh token in a new family.
- Implement `SessionService.refresh(rawToken)` → `RefreshTokensService.rotate` plus a new access token, and `SessionService.logout(userId)` → `revokeAllForUser` inside `dataSource.transaction`.
- Create the cookie helper in `src/auth/refresh-cookie.ts`, which sets and clears the cookie `refresh_token` with `httpOnly: true`, `sameSite: 'strict'`, `path: '/auth'`, `secure: nodeEnv === 'production'` and `maxAge` = `JWT_REFRESH_TTL` × 1000. Clearing uses `res.clearCookie` with the same `httpOnly`, `sameSite`, `path` and `secure` values; Express 5 ignores `maxAge` there and sends an `Expires` in the past.
- Add these endpoints to `AuthController`:
  - `POST /auth/login` (200): returns the `TokenResponse` representation and sets the cookie.
  - `POST /auth/refresh` (200): reads `req.cookies.refresh_token`, returns `TokenResponse` and sets the rotated cookie. A missing cookie → `INVALID_REFRESH_TOKEN`.
  - `POST /auth/logout` (204, `@UseGuards(JwtAuthGuard)`): uses `@CurrentUser()` and clears the cookie.
  Use `@Res({ passthrough: true })` to set cookies, and `@Header('Cache-Control', 'no-store')` on login and refresh, because their bodies carry a token. Create `TokenResponseDto` in `src/auth/dto/` and document the three endpoints in OpenAPI.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/auth/session.service.spec.ts | Unit | unknown email calls `verifyDummy` and gives `INVALID_CREDENTIALS`; wrong password gives `INVALID_CREDENTIALS`; unconfirmed with right password gives `EMAIL_NOT_CONFIRMED`; success issues a new family |
| test/auth-session.e2e-spec.ts | E2E | login 200 + `Set-Cookie` attributes + `Cache-Control: no-store`; 401 (with `WWW-Authenticate`) and 403 branches; refresh 200 with rotation; repeated cookie 200 within the grace window and 401 after it (`revoked_at` moved back); missing cookie 401; logout without a token 401; logout 204 revokes every session; 400 validation wiring |

**Dependencies:** SI-02.6, SI-02.7, SI-02.9

**Acceptance criteria:**
- `POST /auth/login` with a confirmed user's credentials returns 200 with `{ accessToken, tokenType: "Bearer", expiresIn: 900 }`, `Cache-Control: no-store` and `Set-Cookie: refresh_token=…; HttpOnly; SameSite=Strict; Path=/auth`
- `POST /auth/login` with a non-existent email returns 401 with `INVALID_CREDENTIALS` and `WWW-Authenticate: Bearer`, the same status, code and headers as a wrong password, so email existence isn't revealed
- `POST /auth/login` with correct credentials of an unconfirmed user returns 403 with `EMAIL_NOT_CONFIRMED`
- `POST /auth/login` with an unconfirmed user and a wrong password returns 401 with `INVALID_CREDENTIALS`, not 403
- `POST /auth/refresh` with a valid `refresh_token` cookie returns 200 with a new access token, `Cache-Control: no-store` and a different `refresh_token` cookie
- `POST /auth/refresh` with a refresh cookie used less than 10 seconds before returns 200 with a new access token and a cookie for the same successor token
- `POST /auth/refresh` with a refresh cookie used more than 10 seconds before returns 401 with `TOKEN_REUSE_DETECTED`; the newer cookie of that session then also returns 401 with `INVALID_REFRESH_TOKEN`
- `POST /auth/refresh` without the cookie returns 401 with `INVALID_REFRESH_TOKEN`
- `POST /auth/logout` with a valid access token returns 204 with no response body, and the cookie is cleared; the current refresh cookie of every one of the user's sessions now returns 401 with `INVALID_REFRESH_TOKEN`, and no older cookie of those sessions is accepted (401)
- `POST /auth/logout` without an access token returns 401 with `INVALID_ACCESS_TOKEN`

---

### SI-02.11 — Current user endpoint

**Description:** Expose `GET /users/me` as the authenticated profile endpoint and the first route guarded by `JwtAuthGuard` outside auth (TD-25).

**Technical actions:**
- Create `UsersController` (`@Controller('users')`) with `GET /users/me` guarded by `JwtAuthGuard` and marked `@Header('Cache-Control', 'no-store')` (personal data). It reads `@CurrentUser()` and returns the `User` representation (API Contracts → Representations).
- Implement `UsersService.getProfile(userId)`, which combines `findById` and `ChannelsService.findByUserId`. When the user no longer exists, throw `InvalidAccessTokenException` (401) carrying `WWW-Authenticate: Bearer error="invalid_token"`.
- Update `UsersModule` to import `JwtAuthModule` and `ChannelsModule`. Confirm there's no circular import: `ChannelsModule` doesn't import `UsersModule`.
- Document `GET /users/me` in OpenAPI, reusing `UserResponseDto`.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| test/users.e2e-spec.ts | E2E | 200 profile shape + `Cache-Control: no-store`; 401 with the matching `WWW-Authenticate` value without a token, with an expired token, with a refresh JWT used as bearer, and after the user is deleted |
| src/users/users.module.integration.spec.ts | Integration | (updated) compiles with `JwtAuthModule` and `ChannelsModule` |
| src/users/users.service.integration.spec.ts | Integration | (updated) provides `ChannelsService`, now a dependency of `UsersService` |

**Dependencies:** SI-02.10

**Acceptance criteria:**
- `GET /users/me` with a valid access token returns 200 with `{ id, email, emailConfirmedAt, createdAt, channel: { id, handle, name, description: null } }`, `Cache-Control: no-store` and no `passwordHash`
- `GET /users/me` without an `Authorization` header returns 401 with `INVALID_ACCESS_TOKEN` and `WWW-Authenticate: Bearer`
- `GET /users/me` with the refresh JWT sent as a bearer token returns 401 with `INVALID_ACCESS_TOKEN` and `WWW-Authenticate: Bearer error="invalid_token"`
- `GET /users/me` with a valid token of a deleted user returns 401 with `INVALID_ACCESS_TOKEN` and `WWW-Authenticate: Bearer error="invalid_token"`

---

### SI-02.12 — Password recovery

**Description:** Request a reset link by email and set a new password with the emailed token, revoking every session and confirming the email (TD-19).

**Technical actions:**
- Create `ForgotPasswordDto` (`email`: trimmed, lowercased, `@IsEmail()`) and `ResetPasswordDto` (`token`: hex, 64 characters; `password`: `@IsString()`, `@MinLength(8)`, `@MaxLength(128)`).
- Implement `PasswordResetService.requestReset(email)`. If the user exists, whether confirmed or not, issue a `password_reset` token (which invalidates the earlier ones) and publish the password-reset-requested event after commit. It always resolves without a value.
- Implement `PasswordResetService.reset(token, password)`, which runs one transaction:
  1. `ActionTokensService.consume(password_reset)`; when it returns null, throw `InvalidOrExpiredTokenException`.
  2. Hash and `updatePasswordHash`.
  3. `markEmailConfirmed`.
  4. `RefreshTokensService.revokeAllForUser`.
- Add `POST /auth/forgot-password` and `POST /auth/reset-password` to `AuthController`, both with `@HttpCode(204)`.
- Document both endpoints in OpenAPI.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/auth/password-reset.service.spec.ts | Unit | unknown email → no token and no event; known email → event published after commit; null consume → `INVALID_OR_EXPIRED_TOKEN` |
| src/auth/password-reset.service.integration.spec.ts | Integration | reset is atomic: hash updated, email confirmed, refresh tokens revoked, token used, or none of these if any step fails |
| test/auth-password-reset.e2e-spec.ts | E2E | forgot 204 for known and unknown emails; reset 204 then login with the new password; reused or expired token 400; old sessions revoked; 400 validation wiring |

**Dependencies:** SI-02.7, SI-02.8, SI-02.10

**Acceptance criteria:**
- `POST /auth/forgot-password` with a registered email returns 204 with no response body and delivers an email containing a `${APP_FRONTEND_URL}/reset-password?token=` link
- `POST /auth/forgot-password` with an unknown email returns 204 with no response body, and no email is sent
- `POST /auth/reset-password` with a valid token and new password returns 204; login with the new password returns 200 and login with the old password returns 401 `INVALID_CREDENTIALS`
- After a successful reset, the current refresh cookie of every earlier session returns 401 with `INVALID_REFRESH_TOKEN`, and no older cookie of those sessions is accepted (401)
- A reset on an unconfirmed account sets `emailConfirmedAt`, and that user can log in
- `POST /auth/reset-password` with an already-used or expired token returns 400 with `INVALID_OR_EXPIRED_TOKEN`
- Requesting a second reset makes the first reset link unusable

---

### SI-02.13 — Rate limiting on auth endpoints

**Description:** Throttle `/auth/*` per IP with a default tier and a stricter tier for credential and email-triggering endpoints (TD-08, TD-21).

**Technical actions:**
- Install `@nestjs/throttler@^6.8.0`. Add the `throttle` namespace in `src/auth/`: `THROTTLE_TTL_MS` (default 60000), `THROTTLE_LIMIT` (default 10), `THROTTLE_STRICT_LIMIT` (default 5). Set high values in `.env.test` (`THROTTLE_LIMIT=1000`, `THROTTLE_STRICT_LIMIT=1000`) so other suites aren't throttled.
- In `AuthModule`, register `ThrottlerModule.forRootAsync({ ...throttleConfig.asProvider(), useFactory })` with two named throttlers: `default` and `strict`, both using `THROTTLE_TTL_MS` with their own limits. Don't register `ThrottlerGuard` as `APP_GUARD`, so the limits stay scoped to auth.
- Create `AuthThrottlerGuard` in `src/auth/auth-throttler.guard.ts`, extending `ThrottlerGuard` and overriding `throwThrottlingException` to set the standard `Retry-After` header (seconds, from `timeToBlockExpire`) before throwing. v6.8.0 names the header `Retry-After-<name>` for every throttler except `default`, so a `strict` block would otherwise send only `Retry-After-strict`.
- On `AuthController`, apply `@UseGuards(AuthThrottlerGuard)` and `@SkipThrottle({ strict: true })`. On `login`, `forgot-password` and `resend-confirmation`, apply `@SkipThrottle({ strict: false })` so both tiers apply there. Decorators are keyed by throttler name, as v6 requires.
- Confirm that the 429 response passes through `HttpExceptionFilter` as `{ statusCode: 429, error: 'TOO_MANY_REQUESTS', message }`, and add the 429 `@ApiResponse` to every `/auth/*` handler.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| test/auth-throttle.e2e-spec.ts | E2E | with `throttleConfig.KEY` overridden to low limits: 6th login in the window → 429 shape with a standard `Retry-After`; 11th register → 429; `GET /health` and `GET /users/me` never throttled |
| src/auth/auth.module.integration.spec.ts | Integration | (updated) compiles with `ThrottlerModule.forRootAsync` |

**Dependencies:** SI-02.9, SI-02.10, SI-02.11, SI-02.12

**Acceptance criteria:**
- With default limits, the 6th `POST /auth/login` from the same IP within 60s returns 429 with `{ statusCode: 429, error: "TOO_MANY_REQUESTS", message }` and a `Retry-After` header holding a positive number of seconds
- With default limits, the 11th `POST /auth/register` from the same IP within 60s returns 429; the 6th still succeeds
- `GET /health` and `GET /users/me` aren't rate-limited by these throttlers
- Starting the app with `THROTTLE_LIMIT=abc` exits non-zero with a validation error naming `THROTTLE_LIMIT`

---

### SI-02.14 — Expired token cleanup job

**Description:** Run a daily job that deletes refresh and email-token rows that expired more than 7 days ago (TD-24).

**Technical actions:**
- Install `@nestjs/schedule@^6.1.3` (last CommonJS major; v12 is ESM-only) and register `ScheduleModule.forRoot()` in `AppModule`.
- Add `deleteExpiredBefore(cutoff)` to `RefreshTokensService` and `ActionTokensService`. Each runs one `DELETE … WHERE expires_at < $1` and returns the affected count.
- Create `TokenCleanupService` in `AuthModule`. Its method has `@Cron(CronExpression.EVERY_DAY_AT_3AM, { name: 'auth-token-cleanup' })`, computes `cutoff = now − 7 days`, calls both deletes and logs the counts.
- Move `test/app.e2e-spec.ts` to `createE2eApp()` and close the app after each test; otherwise the cron timer keeps Jest running.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| src/auth/token-cleanup.service.integration.spec.ts | Integration | rows expired more than 7 days ago are deleted in both tables; rows expired more recently and live rows are kept; returned counts match |
| test/app.e2e-spec.ts | E2E | (updated) after boot, `SchedulerRegistry` has the `auth-token-cleanup` job; the app is closed |

**Dependencies:** SI-02.5, SI-02.7

**Acceptance criteria:**
- Running the cleanup deletes refresh tokens and action tokens whose `expires_at` is more than 7 days in the past, and keeps every other row
- A revoked refresh token that hasn't been expired for 7 days is kept, so reuse detection still works for it
- After app boot, the `SchedulerRegistry` contains a cron job named `auth-token-cleanup`

---

### SI-02.15 — Documentation alignment

**Description:** Update the agent-facing and setup docs for the auth flows, new namespaces and Mailpit-based verification.

**Technical actions:**
- Update `nestjs-project/CLAUDE.md`:
  - the new namespaces (`mail`, `jwt`, `auth`, `throttle`, `APP_FRONTEND_URL`);
  - Mailpit UI at `http://localhost:8025`;
  - `configureApp` as the only place for global HTTP setup, which E2E tests must use through `test/utils/create-e2e-app.ts`;
  - the `test/utils/mailpit.ts` and `db-cleanup.ts` helpers.
- Add a manual auth smoke sequence to the environment-verification commands in `nestjs-project/CLAUDE.md`: register → read token in Mailpit → confirm → login → `GET /users/me`.
- Update the testing guide (`.claude/skills/testing-guide-nestjs-project/references/external-systems.md`, email section) to point to `test/utils/mailpit.ts`. Make sure every `.env.example` block lists the variables of its fragment.
- Run `npm run openapi:export` to produce the final `nestjs-project/openapi.json`, and document `/docs` and the export script in `nestjs-project/CLAUDE.md`.

**Tests:**

| File | Layer | Verifies |
|------|-------|----------|
| test/openapi.e2e-spec.ts | E2E | (updated) every endpoint of the Authorization Matrix is documented with the success and error statuses of API Contracts; only `/auth/logout` and `/users/me` require `access-token` |

**Dependencies:** SI-02.13, SI-02.14, SI-02.11

**Acceptance criteria:**
- Every variable declared in `src/**/*.env.ts` appears in `.env.example` under its namespace block
- Following `nestjs-project/CLAUDE.md` from a clean clone (`cp .env.example .env`, `docker compose up -d`, `npm install`, `npm test -- --runInBand`, `npm run test:e2e`) gets every suite passing with no undocumented step
- The documented smoke sequence, run by hand, ends with `GET /users/me` returning 200
- `openapi.json` lists every endpoint of the Authorization Matrix, and the register request schema shows a minimum password length of 8

---

## Technical Specifications

### Data Model

All primary keys use `gen_random_uuid()`; all timestamps are `timestamptz`.

#### User (`users`)

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | uuid | PK, generated | |
| email | varchar(254) | not null, unique (`UQ_users_email`) | stored trimmed and lowercased |
| password_hash | varchar(255) | not null | Argon2id PHC string; `select: false` |
| email_confirmed_at | timestamptz | nullable | null = unconfirmed |
| created_at | timestamptz | not null, default now() | |
| updated_at | timestamptz | not null, default now() | |

#### Channel (`channels`)

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | uuid | PK, generated | |
| user_id | uuid | not null, unique, FK → users.id ON DELETE CASCADE | one channel per user |
| handle | varchar(50) | not null, unique (`UQ_channels_handle`) | `[a-z0-9_]`, from email prefix (TD-10, TD-22) |
| name | varchar(100) | not null | defaults to handle; editable in Phase 04 |
| description | text | nullable | |
| created_at | timestamptz | not null, default now() | |
| updated_at | timestamptz | not null, default now() | |

**Relations:** Channel → User (one-to-one; `channels` owns the FK); inverse `User.channel` (lazy)

#### UserActionToken (`user_action_tokens`)

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | uuid | PK, generated | |
| user_id | uuid | not null, FK → users.id ON DELETE CASCADE | |
| type | enum `user_action_token_type` (`email_confirmation`, `password_reset`) | not null | |
| token_hash | char(64) | not null, unique | SHA-256 hex of the raw 32-byte token; `select: false` |
| expires_at | timestamptz | not null | +24h confirmation / +1h reset |
| used_at | timestamptz | nullable | set by atomic consume |
| created_at | timestamptz | not null, default now() | |
| updated_at | timestamptz | not null, default now() | |

**Relations:** UserActionToken → User (many-to-one); inverse `User.actionTokens` (one-to-many, lazy)
**Indexes:** (user_id, type); (expires_at)

#### RefreshToken (`refresh_tokens`)

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | uuid | PK | equals the JWT `jti` |
| user_id | uuid | not null, FK → users.id ON DELETE CASCADE | |
| family_id | uuid | not null | one family per login |
| expires_at | timestamptz | not null | equals the JWT `exp` |
| revoked_at | timestamptz | nullable | |
| replaced_by_id | uuid | nullable, FK → refresh_tokens.id ON DELETE SET NULL | set on rotation; non-null + presented again after the grace window = reuse |
| created_at | timestamptz | not null, default now() | |
| updated_at | timestamptz | not null, default now() | |

**Relations:** RefreshToken → User (many-to-one), inverse `User.refreshTokens` (one-to-many, lazy); RefreshToken → RefreshToken (`replaced_by`, many-to-one), inverse `replaces` (one-to-many, lazy)
**Indexes:** (user_id); (family_id); (expires_at); (replaced_by_id)

---

### API Contracts

Every request and response body is `application/json`. Fields are camelCase, ids are strings, timestamps are ISO-8601 UTC strings, and a field with no value is `null`, never omitted.

#### Representations

**User**
- id: string (uuid)
- email: string
- emailConfirmedAt: string (ISO-8601 UTC) | null
- createdAt: string (ISO-8601 UTC)
- channel: Channel

**Channel**
- id: string (uuid)
- handle: string
- name: string
- description: string | null

**TokenResponse**
- accessToken: string (JWT)
- tokenType: "Bearer"
- expiresIn: number (seconds, 900)

#### POST /auth/register (SI-02.8)

**Request headers:**
- Content-Type: application/json

**Request body:**
- email: string, required — trimmed and lowercased, valid email, max 254
- password: string, required — 8–128 characters

**Response 201:** User (`emailConfirmedAt` and `channel.description` are `null`)

**Response headers:**
- Cache-Control: no-store

_No `Location` header: there's no `GET /users/:id` in this phase, and `/users/me` can't serve as one because it depends on the caller's access token, which registration doesn't issue._

**Error responses:**
- 409 EMAIL_ALREADY_EXISTS: email already registered
- 409 CHANNEL_HANDLE_UNAVAILABLE: all 5 handle candidates taken
- 400 validation error

#### POST /auth/confirm-email (SI-02.9)

**Request body:**
- token: string, required — 64 hex characters

**Response 204:** no body

**Error responses:**
- 400 INVALID_OR_EXPIRED_TOKEN: unknown, used, expired or wrong-type token
- 400 validation error

#### POST /auth/resend-confirmation (SI-02.9)

**Request body:**
- email: string, required — valid email

**Response 204:** no body (identical for unknown, confirmed and unconfirmed emails)

**Error responses:**
- 400 validation error
- 429 TOO_MANY_REQUESTS (strict tier) — with `Retry-After`

#### POST /auth/login (SI-02.10)

**Request body:**
- email: string, required — valid email
- password: string, required — non-empty, max 128

**Response 200:** TokenResponse

**Response headers:**
- Set-Cookie: `refresh_token=<jwt>; HttpOnly; SameSite=Strict; Path=/auth; Max-Age=604800` (+ `Secure` in production)
- Cache-Control: no-store

**Error responses:**
- 401 INVALID_CREDENTIALS: unknown email or wrong password — with `WWW-Authenticate: Bearer`
- 403 EMAIL_NOT_CONFIRMED: correct credentials, email unconfirmed
- 400 validation error
- 429 TOO_MANY_REQUESTS (strict tier) — with `Retry-After`

#### POST /auth/refresh (SI-02.10)

**Request headers:**
- Cookie: refresh_token=<jwt>

**Response 200:** TokenResponse

**Response headers:**
- Set-Cookie: rotated `refresh_token=<jwt>; HttpOnly; SameSite=Strict; Path=/auth; Max-Age=604800` (+ `Secure` in production)
- Cache-Control: no-store

**Error responses:**
- 401 INVALID_REFRESH_TOKEN: cookie missing, bad signature, expired, unknown or revoked, including an already-rotated token repeated within the grace window after its family was revoked — with `WWW-Authenticate: Bearer`
- 401 TOKEN_REUSE_DETECTED: already-rotated token presented after the grace window, or within it when its successor was already rotated and the family is still active; its family is revoked — with `WWW-Authenticate: Bearer`

_An already-rotated token presented within `AUTH_REFRESH_GRACE_TTL` (10 s) of its rotation returns 200 with the successor token._

#### POST /auth/logout (SI-02.10)

**Request headers:**
- Authorization: Bearer <access_token>

**Response 204:** no body

**Response headers:**
- Set-Cookie: `refresh_token=; HttpOnly; SameSite=Strict; Path=/auth; Expires=Thu, 01 Jan 1970 00:00:00 GMT` (+ `Secure` in production) — clears the cookie

**Error responses:**
- 401 INVALID_ACCESS_TOKEN — with `WWW-Authenticate: Bearer` (no token) or `Bearer error="invalid_token"` (token presented but invalid)

#### POST /auth/forgot-password (SI-02.12)

**Request body:**
- email: string, required — valid email

**Response 204:** no body (identical for known and unknown emails)

**Error responses:**
- 400 validation error
- 429 TOO_MANY_REQUESTS (strict tier) — with `Retry-After`

#### POST /auth/reset-password (SI-02.12)

**Request body:**
- token: string, required — 64 hex characters
- password: string, required — 8–128 characters

**Response 204:** no body

**Error responses:**
- 400 INVALID_OR_EXPIRED_TOKEN
- 400 validation error

#### GET /users/me (SI-02.11)

_Alias of the authenticated user's `User` resource; the canonical `GET /users/:id` isn't part of this phase._

**Request headers:**
- Authorization: Bearer <access_token>

**Response 200:** User

**Response headers:**
- Cache-Control: no-store

**Error responses:**
- 401 INVALID_ACCESS_TOKEN: missing, malformed, expired or non-access token, or the user no longer exists — with `WWW-Authenticate: Bearer` (no token) or `Bearer error="invalid_token"` (token presented but invalid)

_Every `/auth/*` endpoint can also return 429 TOO_MANY_REQUESTS (default tier), always with a standard `Retry-After` header in seconds._

---

### Authorization Matrix

Routes are public unless they declare `@UseGuards(JwtAuthGuard)`; there is no global authentication guard.

| Endpoint | Public | Authenticated | Role |
|----------|--------|---------------|------|
| POST /auth/register | ✓ | | |
| POST /auth/confirm-email | ✓ | | |
| POST /auth/resend-confirmation | ✓ | | |
| POST /auth/login | ✓ | | |
| POST /auth/refresh | ✓ (refresh cookie) | | |
| POST /auth/logout | | ✓ | |
| POST /auth/forgot-password | ✓ | | |
| POST /auth/reset-password | ✓ | | |
| GET /users/me | | ✓ | |

---

### Error Catalog

**Error response format** (first phase with HTTP endpoints in `nestjs-project`; later phases inherit it):
```
{ statusCode: number, error: string, message: string | string[] }
```
- `error` carries the domain code from this catalog.
- Validation failures use `error: "VALIDATION_ERROR"` with `message: string[]`.
- Other framework `HttpException`s use the status name in SCREAMING_SNAKE_CASE (`NOT_FOUND`, `UNAUTHORIZED`, `TOO_MANY_REQUESTS`, …).
- Unknown errors become `500 INTERNAL_ERROR` with a fixed message.
- Every 401 carries `WWW-Authenticate: Bearer`, or `Bearer error="invalid_token"` when an access token was presented but failed verification or its user no longer exists.
- Every 429 carries a standard `Retry-After` header in seconds.
- `GET /health` keeps the Terminus body.

| Code | HTTP | Message | Trigger |
|------|------|---------|---------|
| EMAIL_ALREADY_EXISTS | 409 | Email is already registered | POST /auth/register when the normalized email exists, including the concurrent-insert race on `UQ_users_email` |
| CHANNEL_HANDLE_UNAVAILABLE | 409 | Could not allocate a channel handle, please try again | POST /auth/register when the base handle and 4 suffixed candidates are taken, or 5 transaction retries hit `UQ_channels_handle` |
| INVALID_OR_EXPIRED_TOKEN | 400 | Token is invalid or has expired | POST /auth/confirm-email or /auth/reset-password with an unknown, used, expired or wrong-type token |
| INVALID_CREDENTIALS | 401 | Invalid email or password | POST /auth/login with an unknown email or a wrong password (same code for both) |
| EMAIL_NOT_CONFIRMED | 403 | Email not confirmed | POST /auth/login with correct credentials while `email_confirmed_at` is null |
| INVALID_REFRESH_TOKEN | 401 | Invalid refresh token | POST /auth/refresh with a missing, unverifiable, expired, unknown, or revoked-but-not-rotated token |
| TOKEN_REUSE_DETECTED | 401 | Refresh token reuse detected | POST /auth/refresh with a token whose `replaced_by_id` is set, after the grace window, or within it when the successor was already rotated and the family is still active; the whole family is revoked |
| INVALID_ACCESS_TOKEN | 401 | Invalid or missing access token | Any `JwtAuthGuard` route with a missing, malformed, expired or non-access bearer token, or a token whose user no longer exists |

---

## Dependency Map

```
SI-02.1 (no deps)
├── SI-02.16
├── SI-02.4 (also SI-02.3)
└── SI-02.6
    └── SI-02.7 (also SI-02.3, SI-02.5)
SI-02.2 (no deps)
SI-02.3 (no deps)
├── SI-02.4
└── SI-02.5
    ├── SI-02.17 (also SI-02.2)
    ├── SI-02.8 (also SI-02.1, SI-02.4, SI-02.6, SI-02.7, SI-02.16, SI-02.17)
    │   └── SI-02.9
    │       └── SI-02.10 (also SI-02.6, SI-02.7)
    │           ├── SI-02.11
    │           └── SI-02.12 (also SI-02.7, SI-02.8)
    └── SI-02.14 (also SI-02.7)
SI-02.13 (after SI-02.9, SI-02.10, SI-02.11, SI-02.12)
SI-02.15 (after SI-02.11, SI-02.13, SI-02.14)
```

## Deliverables

- [ ] Every error response, including 404, 429 and 500, uses `{ statusCode, error, message }` (except the 503 of `/health`, which keeps the Terminus body); validation errors use `VALIDATION_ERROR`
- [ ] Every 401 carries `WWW-Authenticate`, every 429 carries `Retry-After`, and every response with a token or the user's data (register, login, refresh, `/users/me`) carries `Cache-Control: no-store`
- [ ] `users`, `channels`, `user_action_tokens` and `refresh_tokens` are created by migrations registered in the barrel
- [ ] Registration creates user + channel + confirmation token atomically, with a unique `[a-z0-9_]` handle, and sends the confirmation email via Mailpit
- [ ] Email confirmation and resend work; login is blocked until the email is confirmed
- [ ] Login returns an access token and sets the HttpOnly refresh cookie; refresh rotates the token, tolerates a repeat for 10 s and detects reuse; logout revokes every session
- [ ] Password recovery (forgot → email → reset) works, revokes all sessions and confirms the email
- [ ] `GET /users/me` returns the authenticated user and their channel
- [ ] `/auth/*` is rate-limited per IP with default and strict tiers
- [ ] A daily cron deletes refresh and email tokens expired for more than 7 days
- [ ] `mail`, `jwt`, `auth`, `throttle` namespaces and `APP_FRONTEND_URL` are validated by `getEnv()` and documented in `.env.example`
- [ ] Every endpoint is documented in OpenAPI, `nestjs-project/openapi.json` is up to date, and `/docs` is served only outside production
- [ ] `nestjs-project/CLAUDE.md` and the testing guide reflect the auth setup and test helpers
- [ ] All SI tests pass (`docker compose exec nestjs-api npm test -- --runInBand`)
- [ ] E2E tests pass (`docker compose exec nestjs-api npm run test:e2e`)
- [ ] Type/compilation check passes (`docker compose exec nestjs-api npx tsc --noEmit`)
- [ ] Lint passes (`docker compose exec nestjs-api npm run lint`)
- [ ] Project builds successfully (`docker compose exec nestjs-api npm run build`)

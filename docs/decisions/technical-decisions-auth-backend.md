---
scope_type: phase
related_phases: [2]
covers_capabilities:
  - "Serviço de envio de e-mails transacionais"
  - "Cadastro de usuário com e-mail e senha"
  - "Criação automática do canal do usuário a partir do prefixo do e-mail"
  - "Confirmação de conta via e-mail com link de ativação"
  - "Login e controle de sessão do usuário"
  - "Logout"
  - "Recuperação de senha: solicitação via e-mail → link com token → redefinição"
status: decided
date: 2026-04-07
scope_description: "Backend foundation for account lifecycle: password hashing, JWT auth, refresh-token rotation and transport, email-confirmation/reset tokens, transactional email, request validation, error contract, rate limiting, channel-handle generation, token cleanup, CommonJS-compatible library versions, and OpenAPI documentation."
---

# Technical Decisions — Phase 02: Cadastro, Login e Gerenciamento de Conta

_Subprojects in scope:_

- `nestjs-project/` — backend that delivers all account-lifecycle endpoints (register, confirm, login, refresh, logout, password reset) plus transactional email, request validation, error filter, throttling, and channel-handle generation.
- `next-frontend/` — Frontend deferred: registration, login, confirmation and password-recovery screens (`Telas de cadastro, login, confirmação de conta e recuperação de senha`) are not covered by this slice (`covers_capabilities` omits that bullet); they belong to a future `auth-frontend` slice of Phase 02. No Frontend-scope TD here; the Cross-layer TDs (TD-07, TD-11, TD-15, TD-23) already fix the contract those screens will consume.

> TD-01 – TD-10 come from the research round of 2026-04-07. TD-11 – TD-25 were decided on 2026-12-10 during the Phase 02 planning validation (legacy `/plan-phase`). TD-26 – TD-27 were adopted with the approval of the Phase 02 plan (now `docs/phases/phase-02-auth-backend/phase-02-auth-backend.md`) the same day. TD-28 and TD-29 were decided on 2026-12-11, during implementation; TD-29 supersedes TD-13.

---

## TD-01: Password Hashing Algorithm

**Scope:** Backend

**Capability:** Cadastro de usuário com e-mail e senha

**Context:** User registration requires securely storing passwords. The choice of hashing algorithm impacts security against brute-force/GPU attacks and runtime performance.

**Options:**

### Option A: bcrypt
- Industry standard since 1999, adaptive cost factor. Uses `bcrypt` npm package (~800K weekly downloads). Fixed 4KB memory per hash.
- **Pros:** Battle-tested, mature ecosystem, widely understood, simple API (`bcrypt.hash(password, 10)`), excellent NestJS community examples.
- **Cons:** Fixed 4KB memory usage — vulnerable to GPU/ASIC attacks at scale. No memory-hardness tuning. Cost factor is the only knob.

### Option B: Argon2id
- Winner of the 2015 Password Hashing Competition. Uses `argon2` npm package. Hybrid mode (data-dependent + data-independent) resists both GPU and side-channel attacks. Configurable memory (64-128MB+), iterations, and parallelism.
- **Pros:** OWASP-recommended algorithm for new projects (2025+). Memory-hard — GPU/ASIC attacks are orders of magnitude more expensive. Three tunable parameters (memory, time, parallelism). Modern security standard.
- **Cons:** Requires native compilation (uses C bindings — may need build tools in Docker). Slightly more complex configuration (memory/time/parallelism params). Less NestJS-specific documentation compared to bcrypt.

**Recommendation:** **Option B (Argon2id)** — For a greenfield project in 2026, Argon2id is the OWASP-recommended choice. The native build dependency is a one-time Docker setup cost. The project has no legacy constraints favoring bcrypt. OWASP minimum: 19MiB memory, 2 iterations.

**Decision:** B (Argon2id)

**Libraries:** argon2

---

## TD-02: Auth Library Approach

**Scope:** Backend

**Capability:** Login e controle de sessão do usuário

**Context:** NestJS offers two main paths for implementing JWT authentication: using the Passport.js integration (`@nestjs/passport`) or building custom guards directly with `@nestjs/jwt`. This affects code complexity, extensibility, and how auth strategies are organized.

**Options:**

### Option A: @nestjs/passport + @nestjs/jwt (Passport strategies)
- Official NestJS recipe. Uses Passport's strategy pattern: `LocalStrategy` for login (email/password), `JwtStrategy` for protected routes. Guards delegate to Passport for validation.
- **Pros:** Official NestJS documentation and recipe. Plugin architecture — easy to add OAuth, Google, GitHub login later. Well-established pattern with `LocalAuthGuard` and `JwtAuthGuard`. Separates credential validation from JWT validation cleanly.
- **Cons:** Adds abstraction layer (Passport's `validate()` callback pattern). Two extra dependencies (`passport`, `passport-jwt`). Slightly more boilerplate (strategy classes, guard classes). Magic behavior (Passport auto-attaches `req.user`).

### Option B: Custom guards with @nestjs/jwt only (no Passport)
- Build `AuthGuard` directly using NestJS `CanActivate` interface + `JwtService` for token verification. Login endpoint validates credentials manually in the service layer.
- **Pros:** Fewer dependencies (just `@nestjs/jwt`). Full control over the auth flow — no Passport abstractions. Simpler mental model — guard just verifies JWT, service handles login. Less boilerplate for a project that only needs email/password + JWT.
- **Cons:** No plugin architecture for future OAuth/social login. Must manually implement what Passport provides out of the box. Less alignment with official NestJS documentation. Harder to add new auth strategies later.

**Recommendation:** **Option A (@nestjs/passport)** — The project plan includes only email/password auth for now, but the plugin architecture costs little and future phases may add social login. Aligns with official NestJS docs, making onboarding and maintenance easier.

**Decision:** B (Custom guards with @nestjs/jwt only) — diverged from the Recommendation during implementation: custom guards were preferred over `@nestjs/passport` to keep the dependency surface smaller; social login is not on the near-term roadmap, so the plugin-architecture benefit did not justify the extra abstraction layer.

**Libraries:** @nestjs/jwt

---

## TD-03: Refresh Token Strategy

**Scope:** Backend

**Capability:** Login e controle de sessão do usuário

**Context:** JWT access tokens should be short-lived (15min). A refresh token strategy is needed to maintain sessions without forcing re-login. The choice affects security, database load, and complexity. Depends on TD-02 (auth approach).

**Options:**

### Option A: Refresh Token Rotation (stored in DB)
- Each refresh generates a new access token AND a new refresh token. The old refresh token is invalidated. If a reused (old) token is detected, all tokens for that user are revoked (theft detection). Tokens stored in a `refresh_tokens` table in PostgreSQL.
- **Pros:** Theft detection — reuse of an old token signals compromise and triggers revocation. Each token is single-use, limiting attack window. RFC-aligned pattern. No need for Redis — PostgreSQL (already in stack) suffices.
- **Cons:** DB write on every refresh (not just login). Race conditions possible if client sends concurrent refresh requests. More complex implementation (token family tracking, reuse detection). Slightly more DB schema complexity.

### Option B: Long-lived Refresh Token with Blacklist
- Refresh token issued at login, stored in DB. Remains valid until expiry (e.g., 30 days) or explicit revocation. On logout or password change, token is added to a blacklist. Access token refresh does NOT rotate the refresh token.
- **Pros:** Simpler implementation — no rotation logic or family tracking. Fewer DB writes (only on login, logout, and revocation). No race condition issues with concurrent requests. Straightforward revocation model.
- **Cons:** Stolen refresh token remains valid until expiry or manual revocation — no automatic theft detection. Blacklist grows over time (mitigated by TTL cleanup). Less secure than rotation against token theft.

### Option C: Token Versioning (per-user counter)
- Each user has a `tokenVersion` column. The version is included in the refresh token payload. On verification, the token's version is compared against the DB. Incrementing the version invalidates all existing refresh tokens for that user.
- **Pros:** Single DB column per user — minimal storage. O(1) lookup per refresh. Bulk revocation is trivial (increment version). No blacklist table or cleanup needed.
- **Cons:** All-or-nothing revocation — cannot revoke a single session/device without invalidating all. No theft detection. No per-device session management. Less granular than rotation or blacklist.

**Recommendation:** **Option A (Refresh Token Rotation)** — Provides the strongest security model with automatic theft detection. The DB write overhead is acceptable for a video platform (auth refresh is infrequent vs. video operations). PostgreSQL is already in the stack, so no new infrastructure needed. Race conditions can be mitigated with a short grace period for the old token.

**Decision:** A (Refresh Token Rotation)

**Revisions:**
- 2026-12-10 — Reuse of an already-rotated token revokes only that token's family, not every token of the user, and there is no grace period; concurrent refreshes are serialized by a row lock. Rationale: settled during Phase 02 planning; see TD-13.
- 2026-12-11 — A 10-second grace period applies after all. Rationale: see TD-29, which supersedes TD-13.

---

## TD-04: Email Confirmation & Password Reset Tokens

**Scope:** Backend

**Capability:** Transversal — covers: "Confirmação de conta via e-mail com link de ativação", "Recuperação de senha: solicitação via e-mail → link com token → redefinição"

**Context:** Two flows require tokens sent via email: account confirmation and password reset. The choice is between stateless JWT-based tokens (self-contained, verified by signature) and stateful random tokens stored in the database.

**Options:**

### Option A: JWT Signed Tokens (stateless)
- Generate a JWT with the user ID, purpose (confirm/reset), and expiration. Send as a URL parameter. Verify by checking signature and expiration — no DB lookup required.
- **Pros:** No database table needed for tokens. Self-contained — expiration is embedded. Simpler cleanup (tokens expire naturally). Less DB load.
- **Cons:** Cannot be revoked once issued (e.g., if user requests a second reset, the first token remains valid until expiry). Token appears in URL — JWTs are longer than random strings (~200+ chars). Payload is readable (base64) — must not contain sensitive data. If JWT secret is compromised, all tokens are compromised.

### Option B: Random Opaque Tokens in Database
- Generate a cryptographically random token (e.g., `crypto.randomBytes(32)`), hash it, store in a `tokens` table with user_id, type, expires_at, and used_at. Verify by looking up the hash in DB.
- **Pros:** Revocable — can invalidate previous tokens when a new one is requested. Shorter URLs (hex-encoded 32 bytes = 64 chars). Token is opaque — no data leakage. Per-token revocation and usage tracking (used_at). Independent of JWT secret.
- **Cons:** Requires a database table and cleanup job for expired tokens. DB lookup on every verification. Slightly more implementation work (table, hash storage, cleanup).

**Recommendation:** **Option B (Random Opaque Tokens in DB)** — Revocability is important: when a user requests a new password reset, previous tokens should be invalidated. The DB table is trivial to implement, and the tokens table can also serve future needs (e.g., API keys). Keeps email tokens decoupled from the JWT auth system.

**Decision:** B (Random Opaque Tokens in Database)

---

## TD-05: Email Sending Infrastructure

**Scope:** Backend

**Capability:** Serviço de envio de e-mails transacionais

**Context:** Phase 02 requires sending transactional emails: account confirmation and password recovery. The project needs an email sending solution compatible with NestJS. The architecture diagram mentions "Email Service (SMTP)" as a container.

**Options:**

### Option A: @nestjs-modules/mailer (Nodemailer wrapper)
- NestJS-native module built on Nodemailer. Supports SMTP, SES, and other Nodemailer transports. Integrates with template engines (Handlebars, Pug, EJS). Provides `MailerService` injectable via DI.
- **Pros:** NestJS-native DI integration (`MailerModule.forRoot()`). Built-in template engine support (Handlebars, EJS, etc.). Supports multiple transports. Active maintenance (~400K weekly downloads). Works with any SMTP server (MailHog/Mailpit for dev, real SMTP for prod).
- **Cons:** Adds a dependency layer on top of Nodemailer. Template engine adds another dependency (e.g., Handlebars). Configuration is more opinionated.

### Option B: Nodemailer directly
- Use `nodemailer` package directly, wrapped in a custom NestJS service. Full control over transport, templates, and sending logic.
- **Pros:** No wrapper overhead — direct Nodemailer API. Maximum flexibility. ~5M weekly downloads, most battle-tested Node.js email library. Zero NestJS-specific abstraction to learn.
- **Cons:** Must build NestJS integration manually (DI provider, config, module). Must handle templates manually (string interpolation or manual template engine setup). More boilerplate for something @nestjs-modules/mailer already solves.

### Option C: Resend (API service)
- Cloud email API with clean SDK. API-first approach — no SMTP configuration. Free tier: 3,000 emails/month.
- **Pros:** Best developer experience — clean API, React Email support. Managed deliverability and IP reputation. No SMTP server setup needed. Free tier sufficient for development and small-scale production.
- **Cons:** External service dependency — adds vendor lock-in. Requires internet access (no offline dev without mocking). Free tier limit may be constraining. Not SMTP-based — doesn't match the architecture diagram's "Email Service (SMTP)" container. API key management.

**Recommendation:** **Option A (@nestjs-modules/mailer)** — Best NestJS integration with minimal boilerplate. Supports SMTP (matching the architecture diagram), works with MailHog/Mailpit for local development without external dependencies, and scales to any SMTP provider in production. Template engine support (Handlebars) simplifies email formatting. No vendor lock-in.

**Decision:** A (@nestjs-modules/mailer)

**Libraries:** @nestjs-modules/mailer, nodemailer, handlebars

---

## TD-06: Request Validation Library

**Scope:** Backend

**Capability:** Transversal — covers: "Cadastro de usuário com e-mail e senha", "Login e controle de sessão do usuário", "Recuperação de senha: solicitação via e-mail → link com token → redefinição"

**Context:** Phase 02 introduces the first HTTP endpoints with user input (registration, login, password reset). A runtime validation library is needed to validate DTOs — rejecting invalid payloads before they reach the service layer. NestJS supports multiple approaches through its `ValidationPipe` and custom pipes.

**Options:**

### Option A: class-validator + class-transformer
- Decorator-based validation directly on TypeScript DTO classes. NestJS's built-in `ValidationPipe` uses class-validator under the hood. Over 80 built-in decorators (`@IsEmail()`, `@MinLength()`, `@IsString()`, etc.) plus support for custom validators. class-transformer handles plain-to-instance conversion (`transform: true`).
- **Pros:** First-class NestJS integration — `ValidationPipe` works out of the box with zero custom pipe code. Decorators co-located with the DTO class serve as documentation. Extensive decorator library covers most validation needs. Official NestJS documentation uses this approach. Supports nested validation, groups, and conditional rules.
- **Cons:** Relies on `reflect-metadata` and experimental decorators — TypeScript runtime coupling. Two separate packages needed (class-validator + class-transformer). Validation rules are not composable as schemas — harder to reuse outside DTOs. No type inference from validation rules (types and validators can drift apart).

### Option B: nestjs-zod (Zod schemas)
- Schema-first approach: define a Zod schema, then generate a DTO class via `createZodDto()`. Uses `ZodValidationPipe` (global or per-route) for validation. TypeScript types are inferred directly from the schema — single source of truth for types and validation.
- **Pros:** Single source of truth — types and validation rules cannot drift. Functional, composable schemas. Growing ecosystem (~5M weekly downloads for Zod). Works well for shared validation (frontend + backend). No dependency on `reflect-metadata` or experimental decorators.
- **Cons:** Requires `nestjs-zod` wrapper package (lower adoption than class-validator in NestJS). Different mental model from standard NestJS patterns — developers must learn Zod's API alongside NestJS. `createZodDto()` adds an abstraction layer. Less NestJS-specific documentation and examples. OpenAPI integration requires additional setup.

**Recommendation:** **Option A (class-validator + class-transformer)** — This is a backend-only project (no shared schemas with frontend), so Zod's single-source-of-truth advantage is less impactful. class-validator is the documented NestJS approach, and the project already uses decorators extensively (TypeORM entities, NestJS DI). Fewer integration surprises with NestJS 11.

**Decision:** A (class-validator + class-transformer)

**Libraries:** class-validator, class-transformer

---

## TD-07: Error Response Standardization

**Scope:** Cross-layer

**Capability:** Transversal — covers: "Cadastro de usuário com e-mail e senha", "Login e controle de sessão do usuário", "Recuperação de senha: solicitação via e-mail → link com token → redefinição"

**Context:** Phase 02 is the first phase introducing public HTTP endpoints. The error response format defined here becomes the contract for all subsequent phases. Consistent error responses are essential for frontend consumption and API usability. The choice affects how domain exceptions, validation errors, and framework errors are presented to clients.

**Options:**

### Option A: Custom Domain Exception Filter — `{ statusCode, error, message }`
- Create a `DomainException` base class with domain error codes (e.g., `EMAIL_ALREADY_EXISTS`). A custom `@Catch(DomainException)` exception filter maps these to `{ statusCode, error, message }`. A separate filter normalizes class-validator errors into the same shape. Framework `HttpException`s pass through NestJS's default handling.
- **Pros:** Domain error codes are explicit and typed — easy for clients to switch on `error` field. Clean separation between domain errors (business logic) and HTTP errors (framework). Error catalog is self-documenting and testable. Custom filters give full control over the response shape. The format is simple and lightweight.
- **Cons:** Two custom filters to maintain (domain + validation). Must keep error catalog in sync with exception classes. Framework errors (404, 500) still use NestJS's default format — slight inconsistency unless a catch-all filter is added.

### Option B: NestJS Default HttpException — `{ statusCode, message, error }`
- Use NestJS's built-in `HttpException` and subclasses (`ConflictException`, `UnauthorizedException`, etc.) directly. No custom exception filter needed — the built-in exception layer formats responses as `{ statusCode, message, error }` where `error` is the HTTP status name (e.g., "Conflict").
- **Pros:** Zero custom code — works out of the box. Consistent with NestJS conventions. Less code to maintain. All HTTP exceptions follow the same format automatically.
- **Cons:** The `error` field contains HTTP status names ("Conflict", "Unauthorized") — not machine-readable domain codes. Clients cannot distinguish between "wrong password" and "expired token" without parsing the `message` string. No typed error catalog. Harder to maintain consistent error documentation. Mixing domain semantics into HTTP exceptions pollutes the framework layer.

### Option C: RFC 9457 Problem Details — `{ type, title, status, detail, instance }`
- Implement the RFC 9457 (Problem Details for HTTP APIs) standard. Responses include a `type` URI for the error, `title` summary, `status` code, `detail` explanation, and `instance` URI. Requires a custom exception filter to format all errors in this shape.
- **Pros:** Industry standard (IETF RFC). Self-documenting via `type` URI. Extensible — custom fields are allowed. Supported by API tooling (OpenAPI, Swagger). Future-proof for complex API ecosystems.
- **Cons:** Overhead for a single-app project — `type` URIs need to be defined and maintained. More verbose response shape. NestJS has no built-in support — requires full custom implementation. Overkill for a project where the only consumer is a first-party Next.js frontend. Learning curve for developers unfamiliar with the RFC.

**Recommendation:** **Option A (Custom Domain Exception Filter)** — Provides machine-readable error codes that the Next.js frontend can switch on, without the overhead of RFC 9457's URI-based type system. The project is single-consumer (first-party frontend), so a simple `{ statusCode, error, message }` format with domain codes balances clarity and simplicity. The custom filter cost is low — two small files.

**Decision:** A (Custom Domain Exception Filter)

**Revisions:**
- 2026-12-10 — Framework `HttpException`s and unknown errors are also normalized to `{ statusCode, error, message }`, through an `HttpException` filter and a catch-all filter. Rationale: closes the inconsistency listed in Option A's cons; see TD-23.

---

## TD-08: Rate Limiting Strategy

**Scope:** Backend

**Capability:** Login e controle de sessão do usuário

**Context:** Auth endpoints (login, register, password reset) are prime targets for brute-force attacks. A rate limiting mechanism is needed to restrict the number of requests per IP within a time window. The project uses NestJS 11 with Express as the HTTP adapter.

**Options:**

### Option A: @nestjs/throttler
- Official NestJS rate limiting module. Provides `ThrottlerModule.forRoot()` configuration with `ttl` (ms) and `limit`. Uses a `ThrottlerGuard` that integrates with NestJS's guard system. Supports `@SkipThrottle()` and `@Throttle()` decorators for per-route overrides. In-memory storage by default, with pluggable stores for Redis/Memcached.
- **Pros:** Native NestJS module — DI integration, decorator-based overrides, guard lifecycle. Scoping via module imports (can restrict to specific modules). `@SkipThrottle()` decorator for exempting routes. Supports multiple named throttlers for different rate limits. Active maintenance by the NestJS team. v6 supports NestJS 11.
- **Cons:** In-memory storage by default — does not persist across restarts or scale across instances (acceptable for single-instance). Less granular than express-rate-limit (e.g., no built-in `ipv6Subnet` handling). Fewer external store adapters compared to express-rate-limit ecosystem.

### Option B: express-rate-limit
- Express middleware for rate limiting. Configured as a middleware function with `windowMs`, `limit`, and options for headers (standard `RateLimit-*` or legacy `X-RateLimit-*`). Applied via `app.use()` to specific paths or globally. Supports external stores (Redis, Memcached, MongoDB) for distributed deployments.
- **Pros:** Mature library (~8M weekly downloads). Built-in standard headers support (`RateLimit-*` per draft-8). `ipv6Subnet` handling for subnet-aware limiting. Large ecosystem of external stores. Simple middleware API.
- **Cons:** Express middleware — does not integrate with NestJS's guard/decorator system. Cannot use `@SkipThrottle()` or `@Throttle()` decorators — must apply middleware per path. Applied in `main.ts` or as NestJS middleware — outside the module/DI system. Harder to scope to specific modules. No native support for NestJS execution context (WebSocket, GraphQL).

**Recommendation:** **Option A (@nestjs/throttler)** — Native NestJS integration is decisive: the guard system allows scoping rate limiting to `AuthModule` only via module-level `APP_GUARD`, with `@SkipThrottle()` for exemptions. The project is single-instance with no distributed requirements, so in-memory storage is sufficient. Using express-rate-limit would bypass NestJS's DI and guard lifecycle for no clear benefit.

**Decision:** A (@nestjs/throttler)

**Libraries:** @nestjs/throttler

**Revisions:**
- 2026-12-10 — `ThrottlerGuard` is applied with `@UseGuards` on `AuthController` instead of being registered as `APP_GUARD`. Rationale: an `APP_GUARD` provider is global no matter which module declares it, so it can't scope limits to `AuthModule` as the Recommendation assumed. Limits and tiers are in TD-21.

---

## TD-09: Refresh Token Format

**Scope:** Backend

**Capability:** Login e controle de sessão do usuário

**Context:** TD-03 defined the refresh token strategy (rotation with family-based theft detection), but not the token format. Since every refresh operation requires a DB lookup (for rotation and reuse detection), the format choice is about what information the token carries, not whether DB access can be skipped. Depends on TD-02 (auth approach) and TD-03 (refresh strategy).

**Options:**

### Option A: JWT (signed token with payload)
- Refresh token is a JWT signed with a dedicated secret/key, carrying `userId`, `tokenFamily`, `jti` (unique ID) in the payload. On refresh, the `jti` is looked up in the DB to validate rotation state. Expiration is embedded via `exp` claim.
- **Pros:** Consistent format with access token — same signing/verification infrastructure (`@nestjs/jwt`). Payload carries structured data useful for logging and debugging without a DB query. `jti` claim provides a standard unique identifier. Expiration is self-contained via `exp`.
- **Cons:** Payload is base64-readable — leaks `userId` and `tokenFamily` if intercepted (mitigated by HTTPS). Longer than a random string (~200+ chars). Signature verification is technically redundant since DB lookup is mandatory (TD-03).

### Option B: Opaque (random bytes)
- Refresh token is a cryptographically random string (`crypto.randomBytes(32)`, hex-encoded = 64 chars). Stored in DB and looked up by hash on each refresh.
- **Pros:** No data leakage — token is meaningless without DB. Short (64 chars hex). No signing infrastructure needed for refresh tokens.
- **Cons:** Cannot extract any information without a DB query — even basic logging requires a lookup. Different handling from access tokens — two token formats in the codebase. No standard claims (`exp`, `jti`) — expiration must be tracked exclusively in DB.

**Recommendation:** **Option B (Opaque)** — Since DB lookup is mandatory (TD-03), JWT signature adds no security value. Opaque tokens are shorter, leak no data, and are simpler to generate.

**Decision:** A (JWT) — Consistency with the access token format is preferred. The team wants a single token infrastructure using `@nestjs/jwt` for both access and refresh tokens. Payload data (`userId`, `tokenFamily`) simplifies logging and debugging. Data leakage risk is acceptable given HTTPS enforcement.

**Libraries:** @nestjs/jwt

---

## TD-10: Nickname Generation from Email Prefix

**Scope:** Backend

**Capability:** Criação automática do canal do usuário a partir do prefixo do e-mail

**Context:** On registration, a default nickname (channel handle) must be generated automatically from the user's email prefix (the part before `@`). This handle is used as the user's public identifier and must be URL-safe, unique, and reproducible even when the email prefix contains only non-ASCII or special characters. This decision was made during implementation of SI-02 and documented retroactively; the chosen approach was implemented directly without a pre-implementation decision round.

**Options:**

### Option A: Strict allowlist — `[a-z0-9_]` only, empty fallback to `user_<random>`
- Lowercase the email prefix, strip all characters outside `[a-z0-9_]`, truncate to 46 characters (reserving 4 for the `_xxx` uniqueness suffix within the 50-char column limit). If the sanitized result is empty, generate `user_` + 8 random hex characters.
- **Pros:** Produces URL-safe, predictable handles. Handles the worst case (prefix is all special chars) with a well-formed fallback. Consistent character set regardless of locale or email provider.
- **Cons:** Strips hyphens (`-`), which are common in email addresses (e.g., `first-last@...`). May produce very short handles if the prefix is mostly non-ASCII.

### Option B: Broader allowlist — `[a-z0-9_-]` (include hyphen)
- Same as Option A but allows hyphens in the handle.
- **Pros:** Preserves hyphenated email prefixes (common pattern). Fewer characters stripped from real-world emails.
- **Cons:** Hyphens at the start/end of the handle require additional trimming logic. Some platforms disallow leading/trailing hyphens in usernames. Slightly more validation complexity.

### Option C: Transliteration before sanitization
- Transliterate non-ASCII characters to ASCII equivalents (e.g., `ñ → n`, `ü → u`) before applying the allowlist. Falls back to random if transliteration yields nothing.
- **Pros:** Preserves more of the original email prefix intent (especially for non-Latin scripts). Lower rate of fallback to random handles.
- **Cons:** Requires a transliteration library (e.g., `transliteration` or `any-ascii`). Transliteration output varies by locale — `ä` may map to `ae` or `a`. Adds a dependency for an edge case. Non-deterministic across library versions.

**Recommendation:** **Option A** — The platform is a video sharing service with URL-based channel handles. A strict `[a-z0-9_]` allowlist is the simplest and most portable choice: no extra dependencies, no edge cases around hyphen positioning, and the `user_<random>` fallback provides a valid handle even for extreme email prefixes. Hyphens can always be added in a future iteration if user feedback justifies it.

**Decision:** A — `[a-z0-9_]` allowlist with `user_<8-char-random>` fallback when the prefix yields an empty string.

---

## TD-11: Token Transport

**Scope:** Cross-layer

**Capability:** Login e controle de sessão do usuário

**Context:** TD-03 and TD-09 define how refresh tokens rotate and what format they use, but not how either token reaches the client. The backend sets the transport, and the future `next-frontend/` login screen and HTTP client must follow it. Depends on TD-09.

**Options:**

### Option A: Access token in the body, refresh token in an HttpOnly cookie
- Login and refresh return `{ accessToken, tokenType, expiresIn }`. The refresh JWT goes in an HttpOnly cookie `refresh_token` (`SameSite=Strict`, `Path=/auth`, `Secure` in production), and `/auth/refresh` reads it.
- **Pros:** Page scripts can't read the long-lived token, so an XSS can't steal it. `SameSite=Strict` and the `/auth` path keep the cookie off every other request, so no CSRF token is needed.
- **Cons:** Needs `cookie-parser` and cookie handling in tests. Non-browser clients must handle cookies. The frontend keeps the access token in memory and calls refresh after a page reload.

### Option B: Both tokens in the JSON body
- Login and refresh return `{ accessToken, refreshToken }`, and the client sends the refresh token in the request body.
- **Pros:** Simplest to build and test, and works the same for every client.
- **Cons:** The frontend has to store the refresh token itself (localStorage or a script-readable cookie), where an XSS can read it.

### Option C: Both tokens in HttpOnly cookies
- The guard also reads the access token from a cookie.
- **Pros:** Neither token is visible to scripts.
- **Cons:** The access cookie goes out on every request, so mutating endpoints need CSRF protection. `JwtAuthGuard` reads cookies instead of the `Authorization` header.

**Recommendation:** **Option A** — keeps the 7-day token out of reach of scripts without adding CSRF machinery, because only `/auth/*` ever receives the cookie.

**Decision:** A — access token in the body; refresh JWT in the `refresh_token` HttpOnly cookie (`SameSite=Strict`, `Path=/auth`, `Secure` only when `NODE_ENV=production`).

**Libraries:** cookie-parser

---

## TD-12: Token Lifetimes

**Scope:** Backend

**Capability:** Login e controle de sessão do usuário

**Context:** TD-03 assumes a 15-minute access token but sets no refresh lifetime. The same values drive the JWT `exp`, the cookie `Max-Age` and the `refresh_tokens.expires_at` column. Depends on TD-03 and TD-11.

**Options:**

### Option A: 15 minutes / 7 days
- Access JWT lasts 15 minutes; refresh JWT lasts 7 days, and every rotation issues a new 7-day token.
- **Pros:** A stolen refresh token works for at most a week. A user active at least weekly never has to log in again.
- **Cons:** A user away for more than 7 days must log in again.

### Option B: 15 minutes / 30 days
- Same access lifetime with a 30-day refresh token.
- **Pros:** Fewer forced logins for occasional users.
- **Cons:** Four times longer window for a stolen refresh token, and more live rows in `refresh_tokens`.

**Recommendation:** **Option A** — a week balances session length against how long a stolen token stays useful, and rotation already keeps active users logged in.

**Decision:** A — `JWT_ACCESS_TTL=900` and `JWT_REFRESH_TTL=604800` (seconds, from env).

---

## TD-13: Refresh Reuse Scope and Concurrency
<!-- status: superseded-by: auth-backend/TD-29 -->

**Scope:** Backend

**Capability:** Login e controle de sessão do usuário

**Context:** TD-03's option text revokes "all tokens for that user" on reuse and its recommendation suggests a grace period, while TD-09 adds a token family. What gets revoked, and how two concurrent refreshes from one client behave, is still open. Depends on TD-03 and TD-09.

**Options:**

### Option A: Revoke the family, no grace window
- Presenting an already-rotated token returns 401 `TOKEN_REUSE_DETECTED` and revokes every token of that family (one login session). A row lock serializes concurrent refreshes, and the second one counts as reuse.
- **Pros:** Simple and strict. Other devices of the user stay logged in.
- **Cons:** The client has to serialize its refresh calls, or the session ends.

### Option B: Revoke every session of the user
- On reuse, revoke all of the user's refresh tokens on every device, as TD-03's text says.
- **Pros:** Strongest reaction to a suspected theft.
- **Cons:** A single client bug logs the user out everywhere.

### Option C: Revoke the family, with a grace window
- Reuse within a short window (e.g. 10s) after rotation returns 401 without revoking.
- **Pros:** Tolerates racing tabs and retries.
- **Cons:** Needs a `replaced_at` check and a grace env var; an attacker acting inside the window isn't detected.

**Recommendation:** **Option A** — theft detection stays meaningful without logging the user out of unrelated devices, and the frontend can easily serialize refresh calls.

**Decision:** A — revoke the token's family, no grace window; concurrent refreshes are serialized by a pessimistic row lock.

---

## TD-14: Logout Scope

**Scope:** Backend

**Capability:** Logout

**Context:** The project plan lists "Logout" without saying which sessions it ends. Depends on TD-03 and TD-11.

**Options:**

### Option A: Current session only
- Revoke the refresh-token family of the presented session. Other devices stay logged in.
- **Pros:** Matches what users expect from a per-device "log out".
- **Cons:** Logout needs the refresh cookie to find the family. Another way to end every session is still needed.

### Option B: Every session of the user
- `POST /auth/logout`, authenticated by the access token, revokes every refresh token of the user.
- **Pros:** One action ends every session, which is useful after a lost device. Only the user id is needed, so the refresh cookie isn't required.
- **Cons:** Logging out on one device logs out all the others.

**Recommendation:** **Option A** — per-device logout is the common expectation.

**Decision:** B — logout revokes every refresh token of the user. Access tokens already issued stay valid until they expire (at most 15 minutes, TD-12). Diverged from the Recommendation: the user preferred a single "log out everywhere" behavior for this phase.

---

## TD-15: Email Link Target

**Scope:** Cross-layer

**Capability:** Transversal — covers: "Confirmação de conta via e-mail com link de ativação", "Recuperação de senha: solicitação via e-mail → link com token → redefinição"

**Context:** The confirmation and reset emails carry links, but `next-frontend/` doesn't exist yet. Where the links point decides which side owns the `/confirm-email` and `/reset-password` routes. Depends on TD-04.

**Options:**

### Option A: Frontend URL
- Links use `APP_FRONTEND_URL` (`/confirm-email?token=…`, `/reset-password?token=…`). The frontend reads the token and POSTs it to the API.
- **Pros:** The API stays JSON-only with POST actions. Link scanners that prefetch URLs can't consume tokens.
- **Cons:** Until the frontend exists, the links lead nowhere. In Phase 02, flows are tested by reading the token from the Mailpit message.

### Option B: API GET for confirmation
- The confirmation link hits `GET /auth/confirm-email?token=…` on the API directly. The reset link still points to the frontend, because it needs a form.
- **Pros:** Confirmation works without a frontend.
- **Cons:** A GET with side effects; a mail scanner's prefetch can consume the token; the API has to render or redirect to a result page.

**Recommendation:** **Option A** — one consistent link pattern for both flows, and the API never changes state on a GET.

**Decision:** A — links built from `APP_FRONTEND_URL`; the frontend POSTs the token.

---

## TD-16: Login With Unconfirmed Email and Resend

**Scope:** Backend

**Capability:** Transversal — covers: "Confirmação de conta via e-mail com link de ativação", "Login e controle de sessão do usuário"

**Context:** No document says whether an unconfirmed user can log in, or how they recover once the confirmation token has expired. Depends on TD-04.

**Options:**

### Option A: Block, plus a resend endpoint
- Login returns 403 `EMAIL_NOT_CONFIRMED`, but only after the password is verified. `POST /auth/resend-confirmation` always returns 204 and invalidates earlier confirmation tokens.
- **Pros:** Confirmation means something, and users always have a way to recover. Returning 403 only after the password check avoids revealing anything to someone without the password.
- **Cons:** One more endpoint, which must be rate-limited (TD-21).

### Option B: Block, no resend
- Login returns 403 `EMAIL_NOT_CONFIRMED`, and no resend exists.
- **Pros:** Smallest surface.
- **Cons:** A user whose token expired can't recover in Phase 02.

### Option C: Allow login
- Unconfirmed users log in; later phases gate actions on confirmation.
- **Pros:** No friction at signup.
- **Cons:** Confirmation has no effect in this phase, and later phases have to add per-action checks.

**Recommendation:** **Option A** — the only option where confirmation matters and users can recover.

**Decision:** A — 403 `EMAIL_NOT_CONFIRMED` after password verification (a wrong password gives 401 `INVALID_CREDENTIALS`), plus `POST /auth/resend-confirmation` returning 204 in every case.

---

## TD-17: Registration Failure Path

**Scope:** Backend

**Capability:** Transversal — covers: "Cadastro de usuário com e-mail e senha", "Criação automática do canal do usuário a partir do prefixo do e-mail", "Serviço de envio de e-mails transacionais"

**Context:** Registering creates a user, a channel and a confirmation token, then sends an email. What happens when a step fails (especially SMTP) isn't specified. Depends on TD-04 and TD-05.

**Options:**

### Option A: Commit, then send
- User, channel and token are written in one DB transaction, and the email is sent after commit. An SMTP failure is logged and the request still returns 201; the user can use resend (TD-16).
- **Pros:** The DB transaction doesn't wait on SMTP. A DB failure rolls everything back.
- **Cons:** A user can exist without having received the email.

### Option B: Send inside the transaction
- The email is sent before commit, and an SMTP failure rolls back user and channel and returns 5xx.
- **Pros:** Every account has received its email.
- **Cons:** Ties the transaction to SMTP latency and availability; an email can go out for a transaction that later fails to commit.

**Recommendation:** **Option A** — keeps the database consistent without coupling it to SMTP, and the resend endpoint covers the failed send.

**Decision:** A — one transaction for user, channel and token; send after commit; SMTP failure logged without the token.

**Libraries:** @nestjs/event-emitter

**Revisions:**
- 2026-12-11 — The email is sent by an `@nestjs/event-emitter@^3.1.0` listener that receives an event published after commit, instead of a `try/catch` in the service; the response no longer waits for SMTP. Rationale: `.claude/rules/nestjs-services.md` forbids swallowing errors in the request lifecycle and allows it in event handlers.

---

## TD-18: Duplicate Email and Normalization

**Scope:** Backend

**Capability:** Cadastro de usuário com e-mail e senha

**Context:** Neither the response to an already-registered email nor email normalization is defined. Both affect uniqueness and every lookup.

**Options:**

### Option A: 409 `EMAIL_ALREADY_EXISTS`
- Emails are trimmed and lowercased before storage and every lookup. A duplicate returns 409 `EMAIL_ALREADY_EXISTS`.
- **Pros:** Explicit and easy for the frontend to show.
- **Cons:** Reveals that an email is registered; mitigated by rate limiting (TD-21).

### Option B: Neutral 202
- Same response as a successful registration, and the existing owner receives an "account already exists" email.
- **Pros:** No enumeration through registration.
- **Cons:** More complex UX and one more email template; login still distinguishes 401 from 403 (TD-16).

**Recommendation:** **Option A** — clear UX, and the remaining enumeration risk is bounded by the throttler.

**Decision:** A — 409 `EMAIL_ALREADY_EXISTS`, with trim and lowercase normalization.

---

## TD-19: Email Token Lifetimes and Reset Side Effects

**Scope:** Backend

**Capability:** Transversal — covers: "Confirmação de conta via e-mail com link de ativação", "Recuperação de senha: solicitação via e-mail → link com token → redefinição"

**Context:** TD-04 chose opaque DB tokens but set no lifetimes, no rule for older tokens, and no side effects of a successful reset. Depends on TD-03 and TD-04.

**Options:**

### Option A: 24h / 1h; a reset revokes sessions and confirms the email
- Confirmation tokens last 24h, reset tokens 1h. Issuing a token deletes the user's earlier unused tokens of the same type. A successful reset revokes all refresh tokens and confirms the email, because the user proved they own it.
- **Pros:** Short reset window. A reset also recovers an unconfirmed account. A stolen session ends when the owner resets.
- **Cons:** A reset logs the user out on every device.

### Option B: Same, but a reset doesn't confirm the email
- Same lifetimes and revocation, but an unconfirmed account stays unconfirmed after a reset.
- **Pros:** Confirmation stays tied to the confirmation flow only.
- **Cons:** The user proved mailbox ownership and still can't log in until they confirm separately.

**Recommendation:** **Option A** — the reset link already proves ownership of the email, so confirming avoids a pointless second step.

**Decision:** A — 24h / 1h; new tokens invalidate earlier ones of the same type; a reset revokes every refresh token and confirms the email.

---

## TD-20: Password Policy

**Scope:** Backend

**Capability:** Transversal — covers: "Cadastro de usuário com e-mail e senha", "Recuperação de senha: solicitação via e-mail → link com token → redefinição"

**Context:** No length or composition rule exists for passwords at registration and reset. The upper bound also limits Argon2 work per request (TD-01).

**Options:**

### Option A: 8–128 characters, no composition rules
- Length only, following NIST SP 800-63B.
- **Pros:** Lets users choose passphrases. The 128 cap stops oversized payloads from tying up Argon2.
- **Cons:** Allows weak but long-enough passwords (no breached-password check in this phase).

### Option B: 8–128 characters, plus a letter and a digit
- Same length, with composition rules.
- **Pros:** Rejects some trivial passwords.
- **Cons:** NIST advises against composition rules; they push users to predictable patterns.

**Recommendation:** **Option A** — current NIST guidance, and the simplest rule for the frontend to mirror.

**Decision:** A — 8–128 characters, no composition rules.

---

## TD-21: Rate Limit Values

**Scope:** Backend

**Capability:** Transversal — covers: "Login e controle de sessão do usuário", "Confirmação de conta via e-mail com link de ativação", "Recuperação de senha: solicitação via e-mail → link com token → redefinição"

**Context:** TD-08 chose `@nestjs/throttler` but gave no numbers. Endpoints that check credentials or send email need tighter limits than the rest. Depends on TD-08.

**Options:**

### Option A: Two tiers
- Per IP, in memory. Default tier 10 requests per 60s on `/auth/*`. Strict tier 5 requests per 60s on login, forgot-password and resend-confirmation. Values come from `THROTTLE_*` env vars, and tests raise them.
- **Pros:** Credential guessing and email flooding get the tighter limit without slowing the other endpoints.
- **Cons:** Two named throttlers; `@SkipThrottle`/`@Throttle` must be keyed by throttler name.

### Option B: Single limit
- 10 requests per 60s on every `/auth/*` endpoint.
- **Pros:** Simplest configuration.
- **Cons:** Login and email-sending endpoints get the same allowance as the rest.

**Recommendation:** **Option A** — the extra throttler is cheap, and it protects the endpoints that matter most.

**Decision:** A — 10/60s default and 5/60s strict, per IP, in memory, applied only to `AuthController` (see the TD-08 revision).

---

## TD-22: Channel Handle Collisions

**Scope:** Backend

**Capability:** Criação automática do canal do usuário a partir do prefixo do e-mail

**Context:** TD-10 reserves 4 characters for a `_xxx` suffix but doesn't say how it's produced. Users such as `ana@x.com` and `ana@y.com` share a prefix, and two signups can race for the same handle. Depends on TD-10.

**Options:**

### Option A: Random suffix with retry
- Try the base handle first, then `base_` + 3 random `[a-z0-9]` characters, up to 5 candidates in total. A unique violation on insert (the race case) retries the transaction. The channel name defaults to the handle; the description is null.
- **Pros:** Fits the 4 characters TD-10 reserves. Handles are hard to guess.
- **Cons:** Suffixes look random to users.

### Option B: Sequential numeric suffix
- `ana`, `ana_2`, `ana_3`…, with the next number found through a `LIKE` query.
- **Pros:** Easier to read.
- **Cons:** Reveals how many users share a prefix. Can exceed the reserved 4 characters. Still needs a retry on conflict for races.

**Recommendation:** **Option A** — fits TD-10's length budget and needs no prefix scan.

**Decision:** A — base handle, then up to 4 random-suffix candidates; retry on `UQ_channels_handle` violations; `CHANNEL_HANDLE_UNAVAILABLE` when all are taken.

---

## TD-23: Uniform Error Shape

**Scope:** Cross-layer

**Capability:** Transversal — covers: "Cadastro de usuário com e-mail e senha", "Login e controle de sessão do usuário", "Recuperação de senha: solicitação via e-mail → link com token → redefinição"

**Context:** TD-07's cons note that framework errors (404, 401 from guards, 429 from the throttler, 500) keep Nest's default body unless a catch-all filter is added. The frontend consumes all of them. Depends on TD-07.

**Options:**

### Option A: Uniform, with a catch-all filter
- Every error uses `{ statusCode, error, message }`. Domain exceptions use their catalog code. Validation uses `VALIDATION_ERROR` with `message: string[]`. Other `HttpException`s use a status-derived code (`NOT_FOUND`, `TOO_MANY_REQUESTS`, …). Unknown errors return 500 `INTERNAL_ERROR` without leaking details.
- **Pros:** The frontend handles one shape everywhere. Internal error text never reaches the client.
- **Cons:** Two more filters to maintain (HttpException and catch-all).

### Option B: TD-07 as written
- Only domain and validation filters; framework errors keep Nest's default body.
- **Pros:** Less code.
- **Cons:** Two error shapes for the frontend to handle, and `error` holds a status name ("Not Found") instead of a code.

**Recommendation:** **Option A** — one contract for every response, which TD-07 itself flagged as the gap.

**Decision:** A — domain, validation, HttpException and catch-all filters, all producing `{ statusCode, error, message }`.

---

## TD-24: Expired Token Cleanup

**Scope:** Backend

**Capability:** Transversal — covers: "Confirmação de conta via e-mail com link de ativação", "Login e controle de sessão do usuário", "Recuperação de senha: solicitação via e-mail → link com token → redefinição"

**Context:** TD-04 mentions a cleanup job for expired tokens as a cost, but no decision exists. Expired and used rows in `refresh_tokens` and `user_action_tokens` accumulate over time. Depends on TD-03 and TD-04.

**Options:**

### Option A: Defer
- Out of scope for Phase 02; recorded as a follow-up task. `expires_at` indexes are added now.
- **Pros:** Smaller phase, and no new dependency.
- **Cons:** Tables keep growing until the follow-up is done.

### Option B: Scheduled job now
- Add `@nestjs/schedule` with a daily cron that deletes rows whose `expires_at` is more than 7 days in the past.
- **Pros:** Tables stay bounded from day one. The 7-day margin keeps recently revoked refresh tokens long enough for reuse detection.
- **Cons:** One more dependency and SI in this phase.

**Recommendation:** **Option A** — at this phase's volume, growth is negligible.

**Decision:** B — daily `@nestjs/schedule` cron deleting refresh-token and email-token rows expired for more than 7 days. Diverged from the Recommendation: the user preferred to close TD-04's cleanup gap in this phase instead of carrying it as a follow-up.

**Libraries:** @nestjs/schedule

---

## TD-25: Protected Profile Endpoint

**Scope:** Backend

**Capability:** Login e controle de sessão do usuário

**Context:** Proving session control works needs at least one endpoint behind the JWT guard, and the project plan names none for this phase. Depends on TD-02.

**Options:**

### Option A: `GET /users/me`
- Returns the authenticated user and their channel.
- **Pros:** Gives `JwtAuthGuard` and `@CurrentUser` a real consumer, testable end to end; the future frontend needs it to know who is logged in.
- **Cons:** One more endpoint in this phase.

### Option B: No public endpoint
- The guard is tested only through logout or a test-only controller.
- **Pros:** Smaller API surface.
- **Cons:** No real consumer for the guard outside auth; test-only code paths.

**Recommendation:** **Option A** — small cost, and a real consumer is the best proof the guard works.

**Decision:** A — `GET /users/me`.

---

## TD-26: CommonJS-Compatible Library Majors

**Scope:** Backend

**Capability:** Transversal — covers: "Serviço de envio de e-mails transacionais", "Login e controle de sessão do usuário"

**Context:** `nestjs-project` compiles to CommonJS and runs Jest 30 through ts-jest's CommonJS transform. The latest majors of three libraries that TD-02, TD-05 and TD-24 rely on are published as ESM-only (`"type": "module"`): `@nestjs/jwt` 12, `@nestjs/schedule` 12 and `nodemailer` 10. This was found while checking versions during Phase 02 planning.

**Options:**

### Option A: Pin the last CommonJS majors
- Use `@nestjs/jwt@^11.0.2`, `@nestjs/schedule@^6.1.3` and `nodemailer@^9.1.0`. `nodemailer` 9 still satisfies `@nestjs-modules/mailer@4`'s peer range (`>=8.0.5`).
- **Pros:** No change to the build or test toolchain. All three support NestJS 11. Caret ranges keep `npm update` from crossing into the ESM majors.
- **Cons:** Stays one major behind. Upgrading later requires moving the project to ESM.

### Option B: Move build and tests to ESM
- Set `"type": "module"`, emit ESM from tsc, and run Jest with `--experimental-vm-modules` and ts-jest's ESM preset.
- **Pros:** Latest majors, aligned with where the ecosystem is going.
- **Cons:** Jest 30's ESM support is still experimental, and module mocking needs `jest.unstable_mockModule`. Touches every config set up in Phase 01; scope creep inside an auth phase.

**Recommendation:** **Option A** — moving the toolchain to ESM is a separate, project-wide change that shouldn't ride along with an auth phase.

**Decision:** A — adopted with the approval of the Phase 02 plan on 2026-12-10. Moving to ESM is a separate future task.

**Libraries:** @nestjs/jwt, @nestjs/schedule, nodemailer

---

## TD-27: Separate JWT Signing Secrets

**Scope:** Backend

**Capability:** Login e controle de sessão do usuário

**Context:** TD-09 makes the refresh token a JWT signed with "a dedicated secret/key", but doesn't define the env contract. The choice sets the keys of the `jwt` namespace in the Joi schema, `.env.example`, `.env.test` and Compose, and decides whether a refresh token could ever pass as an access token. Depends on TD-09.

**Options:**

### Option A: Two secrets
- `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`, each at least 32 characters. The env schema rejects equal values. Both tokens also carry a `typ` claim.
- **Pros:** A refresh token can't verify as an access token even if the `typ` check had a bug. The secrets can rotate independently.
- **Cons:** Two secrets to manage per environment.

### Option B: One secret, told apart by `typ`
- Both tokens are signed with one secret, and only the `typ` claim tells them apart.
- **Pros:** One env var.
- **Cons:** A missing `typ` check lets a 7-day refresh token work as a bearer token. One leaked secret compromises both tokens.

**Recommendation:** **Option A** — the cost is one env var, and signature verification itself stops refresh tokens from being used as bearer tokens.

**Decision:** A — adopted with the approval of the Phase 02 plan on 2026-12-10.

---

## TD-28: API Documentation (OpenAPI)

**Scope:** Cross-layer

**Capability:** Transversal — covers: "Cadastro de usuário com e-mail e senha", "Confirmação de conta via e-mail com link de ativação", "Login e controle de sessão do usuário", "Logout", "Recuperação de senha: solicitação via e-mail → link com token → redefinição"

**Context:** `.claude/rules/nestjs-controllers.md` and `nestjs-dtos.md` require `@nestjs/swagger` annotations and an exported `openapi.json` as the contract for the frontend, but the Phase 02 plan didn't include them. The rules don't say whether the running API serves the documentation.

**Options:**

### Option A: Serve `/docs` outside production
- Swagger UI at `/docs` and JSON at `/docs-json` when `NODE_ENV` isn't `production`, plus the exported file.
- **Pros:** Easy to explore the API in development; the API map isn't published in production.
- **Cons:** Behaviour differs by environment.

### Option B: Serve `/docs` in every environment
- Swagger UI at `/docs` and JSON at `/docs-json` are mounted unconditionally, plus the exported file.
- **Pros:** Same behaviour everywhere.
- **Cons:** Publishes every route and schema.

### Option C: Exported file only
- The app mounts no documentation routes; the OpenAPI document is generated only to the exported `openapi.json`.
- **Pros:** No documentation routes in the app.
- **Cons:** No interactive exploration in development.

**Recommendation:** **Option A** — keeps exploration in development without exposing the API map in production.

**Decision:** A — chosen on 2026-12-11. The export goes to `nestjs-project/openapi.json`; `@nestjs/swagger` is pinned to `^11.4.8` for the reason given in TD-26.

**Libraries:** @nestjs/swagger

**Revisions:**
- 2026-12-16 — Escopo ampliado: Option A vale para toda a API do `nestjs-project` (todos os controllers atuais e futuros), não só os de auth da Phase 02. Rationale: a necessidade "implementar a doc openapi no projeto nest.js" é transversal ao projeto. O campo Capability do TD lista só capabilities de auth, mas a implementação já cobre todos os controllers (app, auth, users, health): `@nestjs/swagger` em todos, `SwaggerModule.setup('docs', …)` em `src/app.setup.ts` só fora de produção, e o export via `npm run openapi:export` gera `nestjs-project/openapi.json`. Option, rotas e path do export não mudam.
- 2026-12-16 — Nível de detalhe da spec: `openapi.json` deve descrever por completo cada endpoint — parâmetros (body/query/path/cookie), schemas de resposta, status codes de sucesso e respostas de erro. Rationale: a spec gerada ficou genérica (corpos e respostas sem schema, sem status codes nem erros), o que tira dela o valor de contrato para o frontend (openapi-docs-nestjs/TD-01 gera tipos a partir dela). Aplicação: `@ApiProperty` nos DTOs de request e response (`.claude/rules/nestjs-dtos.md`); `@ApiOkResponse`/`@ApiCreatedResponse`/`@ApiNoContentResponse` com `type` + `@ApiBadRequestResponse`/`@ApiUnauthorizedResponse`/etc. nos controllers (`.claude/rules/nestjs-controllers.md`); um schema de erro compartilhado espelhando o formato `{ statusCode, error, message }` do TD-23. Option, rotas e path do export não mudam.

---

## TD-29: Refresh Reuse Grace Window

**Scope:** Backend

**Capability:** Login e controle de sessão do usuário

**Context:** TD-13 chose no grace window, but `.claude/rules/auth-jwt.md` requires one, so that a client request that races a rotation doesn't end the session. Supersedes TD-13. Revocation scope stays the same: one family.

**Options:**

### Option A: No grace window (TD-13)
- Any presentation of an already-rotated token counts as reuse and revokes the token's family at once.
- **Pros:** Any repeat is detected at once.
- **Cons:** Racing tabs or retries end the session.

### Option B: Grace window that returns the successor token
- For 10 s after a rotation, the previous token gets the token issued by that rotation, without creating a row or revoking anything. It is not tolerated if the successor was already rotated (reuse) or if the family was revoked (401).
- **Pros:** Racing tabs and retries keep working. No raw token is stored, because the successor's JWT is signed again from its row.
- **Cons:** Someone holding a stolen token inside the window gets the successor without being detected until the next rotation.

**Recommendation:** **Option A** — unchanged from TD-13.

**Decision:** B — 10 seconds (`AUTH_REFRESH_GRACE_TTL`), chosen on 2026-12-11.

---

## Decisions Summary

| ID | Scope | Decision | Recommendation | Choice |
|----|-------|----------|---------------|--------|
| TD-01 | Backend | Password Hashing Algorithm | Argon2id | B (Argon2id) |
| TD-02 | Backend | Auth Library Approach | @nestjs/passport + @nestjs/jwt | B (Custom guards with @nestjs/jwt only) |
| TD-03 | Backend | Refresh Token Strategy | Rotation (stored in DB) | A (Refresh Token Rotation) |
| TD-04 | Backend | Email Confirmation & Reset Tokens | Random opaque tokens in DB | B (Random Opaque Tokens in Database) |
| TD-05 | Backend | Email Sending Infrastructure | @nestjs-modules/mailer | A (@nestjs-modules/mailer) |
| TD-06 | Backend | Request Validation Library | class-validator + class-transformer | A (class-validator + class-transformer) |
| TD-07 | Cross-layer | Error Response Standardization | Custom Domain Exception Filter | A (Custom Domain Exception Filter) |
| TD-08 | Backend | Rate Limiting Strategy | @nestjs/throttler | A (@nestjs/throttler) |
| TD-09 | Backend | Refresh Token Format | Opaque (random bytes) | A (JWT) |
| TD-10 | Backend | Nickname Generation from Email Prefix | `[a-z0-9_]` allowlist + random fallback | A (`[a-z0-9_]` + `user_<random>` fallback) |
| TD-11 | Cross-layer | Token Transport | Body + HttpOnly cookie | A (access in body; refresh in HttpOnly cookie, `Path=/auth`, `SameSite=Strict`) |
| TD-12 | Backend | Token Lifetimes | 15 min / 7 days | A (15 min / 7 days) |
| TD-13 | Backend | Refresh Reuse Scope and Concurrency | Revoke family, no grace | Superseded by TD-29 |
| TD-14 | Backend | Logout Scope | Current session only | B (All user sessions) |
| TD-15 | Cross-layer | Email Link Target | Frontend URL | A (Frontend URL via `APP_FRONTEND_URL`) |
| TD-16 | Backend | Login With Unconfirmed Email and Resend | Block + resend endpoint | A (403 `EMAIL_NOT_CONFIRMED` + `POST /auth/resend-confirmation`) |
| TD-17 | Backend | Registration Failure Path | Commit, then send | A (Commit, then send; SMTP failure logged) |
| TD-18 | Backend | Duplicate Email and Normalization | 409 `EMAIL_ALREADY_EXISTS` | A (409 + trim/lowercase normalization) |
| TD-19 | Backend | Email Token Lifetimes and Reset Side Effects | 24h / 1h, reset revokes and confirms | A (24h / 1h; reset revokes sessions and confirms email) |
| TD-20 | Backend | Password Policy | 8–128, no composition rules | A (8–128, no composition rules) |
| TD-21 | Backend | Rate Limit Values | Two tiers | A (10/60s default; 5/60s strict) |
| TD-22 | Backend | Channel Handle Collisions | Random suffix + retry | A (`base_` + 3 random chars, 5 candidates, retry on unique violation) |
| TD-23 | Cross-layer | Uniform Error Shape | Uniform via catch-all | A (Domain + validation + HttpException + catch-all filters) |
| TD-24 | Backend | Expired Token Cleanup | Defer | B (Daily `@nestjs/schedule` cron) |
| TD-25 | Backend | Protected Profile Endpoint | `GET /users/me` | A (`GET /users/me`) |
| TD-26 | Backend | CommonJS-Compatible Library Majors | Pin last CommonJS majors | A (`@nestjs/jwt@^11`, `@nestjs/schedule@^6`, `nodemailer@^9`) |
| TD-27 | Backend | Separate JWT Signing Secrets | Two secrets | A (`JWT_ACCESS_SECRET` ≠ `JWT_REFRESH_SECRET`) |
| TD-28 | Cross-layer | API Documentation (OpenAPI) | `/docs` outside production | A (Swagger UI outside production + exported `openapi.json`) |
| TD-29 | Backend | Refresh Reuse Grace Window | No grace window | B (10 s grace; returns the successor token) |

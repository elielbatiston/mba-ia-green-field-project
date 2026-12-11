# Phase 02 — Account Registration, Login and Session Management — Progress

**Status:** in_progress
**SIs:** 1/17 completed

### SI-02.1 — Error contract and global HTTP setup
- **Status:** completed
- **Tests:** passing — 10 unit (3 suites); 5 e2e (error-format, health); tsc clean; lint 0 errors
- **Observations:** (1) added `src/health/terminus-exception.filter.ts` and moved `health.e2e-spec.ts` to `createE2eApp` so the Terminus-body criterion holds; (2) non-HttpException client errors from body parsing (e.g. 413 payload too large) become 500 under the catch-all, as the plan specifies it; (3) pre-existing `no-floating-promises` warning in `main.ts`; (4) `.claude/rules/nestjs-controllers.md` (global APP_GUARD + `@Public()`, mandatory Swagger, `auth-jwt.md` that does not exist) conflicted with this plan — resolved on 2026-12-11: Swagger added to the plan (SI-02.16, TD-28), rule's authentication section aligned with the plan

### SI-02.16 — OpenAPI documentation foundation
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-02.2 — Transactional email infrastructure
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-02.3 — User entity and users service
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-02.4 — Channel entity and handle generation
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-02.5 — Password hashing and email action tokens
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-02.6 — JWT access tokens and authentication guard
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-02.7 — Refresh token rotation store
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-02.17 — Asynchronous auth email dispatch
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-02.8 — Registration
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-02.9 — Email confirmation and resend
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-02.10 — Login, refresh and logout
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-02.11 — Current user endpoint
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-02.12 — Password recovery
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-02.13 — Rate limiting on auth endpoints
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-02.14 — Expired token cleanup job
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-02.15 — Documentation alignment
- **Status:** pending
- **Tests:** —
- **Observations:** none

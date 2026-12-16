# task-openapi-docs-nestjs — Progress

**Status:** completed
**SIs:** 8/8 completed

### SI-1 — Infra: instalar openapi-typescript e openapi-fetch
- **Status:** completed
- **Tests:** no tests
- **Observations:**
  - Installed openapi-typescript 7.13.0 (devDependency) and openapi-fetch 0.17.0 (dependency); APIs match `library-refs.md`.
  - Branch `feature/openapi-docs-nestjs` created from `main` by user's choice; no `dev` branch exists yet, contrary to the Git Flow described in CLAUDE.md.
  - npm emits `EBADENGINE` on the host's Node v23.6.1 (e.g. espree@11.2.0 requires `^20.19.0 || ^22.13.0 || >=24`); install and build succeed.
  - `next-frontend/.gitignore` ignores `.env*`, so the `.env.example` planned in SI-4 will need a `!.env.example` exception to be committable.

### SI-2 — Gerar os tipos do contrato a partir de openapi.json
- **Status:** completed
- **Tests:** no tests
- **Observations:** none

### SI-3 — Checagem de sincronia do contrato no frontend
- **Status:** completed
- **Tests:** no tests
- **Observations:** none

### SI-4 — Módulo do cliente tipado
- **Status:** completed
- **Tests:** no tests
- **Observations:**
  - Added the `!.env.example` exception to `next-frontend/.gitignore` so the planned `.env.example` can be committed.
  - `NEXT_PUBLIC_API_URL=http://localhost:3000` works for calls from the browser. The first server-side consumer running in a container will need a separate variable with the Compose service name (e.g. `http://nestjs-api:3000`).

### SI-5 — Decorator de resposta de erro com enum de códigos
- **Status:** completed
- **Tests:** 3 passing (unit); filters unit suites and `test/error-format.e2e-spec.ts` still pass
- **Observations:**
  - Every `DomainException` subclass has a no-argument constructor, so the decorator reads `code` from an instance; no exception class changed.
  - Added `src/common/errors/error-codes.constants.ts` (`VALIDATION_ERROR`, `TOO_MANY_REQUESTS`, `INTERNAL_ERROR`) and used it in `ValidationException` and `AllExceptionsFilter`, so each non-domain code has one source.
  - Appended by /plan-build append-mode on 2026-12-16; tracks delta from openapi-spec-detail/TD-01.

### SI-6 — Códigos de erro tipados em todas as respostas de erro
- **Status:** completed
- **Tests:** 75 passing (full e2e suite, including 9 new cases in `test/openapi.e2e-spec.ts`)
- **Observations:**
  - Appended by /plan-build append-mode on 2026-12-16; tracks delta from openapi-spec-detail/TD-01 and auth-backend/TD-28 Revision 2026-12-16.
  - `npm run lint` passes with one warning in `src/main.ts:13` (`no-floating-promises`), a file this SI does not touch; left as is.
  - `openapi.json` was regenerated here, so `next-frontend/lib/api/schema.d.ts` is stale until SI-8 regenerates it.

### SI-7 — Cookie de refresh e headers no contrato
- **Status:** completed
- **Tests:** 89 passing (full e2e suite, on the last run; see the flaky test below), 4 passing (unit, `src/common/openapi`)
- **Observations:**
  - Appended by /plan-build append-mode on 2026-12-16; tracks delta from openapi-spec-detail/TD-02 and auth-backend/TD-28 Revision 2026-12-16.
  - `ApiErrorResponse` gained an optional `headers` argument, needed for `Retry-After` on the 429.
  - Logout has two `security` entries, which OpenAPI reads as OR (bearer or cookie), while the API requires the bearer and does not require the cookie. Implemented as the plan specifies; flagged for the user.
  - `test/auth-password-reset.e2e-spec.ts` is flaky: it failed in two runs, on a different test each time, before the full suite passed with no code change. One failure read the registration confirmation email where the reset email was expected. Not touched by this SI; needs its own task.

### SI-8 — Regerar o contrato do frontend com os erros tipados
- **Status:** completed
- **Tests:** no tests (generated types only); `api:check`, `typecheck`, `lint` and `build` pass
- **Observations:**
  - Appended by /plan-build append-mode on 2026-12-16; tracks delta from openapi-spec-detail/TD-01, TD-02.
  - Type-level acceptance criteria were checked with a temporary probe file, since removed: exact error-code union on `/auth/login`, a `case` outside the union rejected, and `/auth/refresh` and `/auth/logout` callable without `params`.

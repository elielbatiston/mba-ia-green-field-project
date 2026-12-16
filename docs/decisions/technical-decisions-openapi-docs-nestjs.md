---
scope_type: ad-hoc
related_phases: [2]
status: decided
date: 2026-12-16
scope_description: "How next-frontend consumes the OpenAPI contract exported by nestjs-project (openapi.json → typed client/codegen) and how the generated frontend artifact stays in sync with it."
---

# Technical Decisions — OpenAPI Contract Consumption and Sync (NestJS → Next.js)

_Subprojects in scope:_

- `nestjs-project/` — producer of the contract. No open decision on the backend side: `auth-backend/TD-28` (Option A, extended to the whole API by its 2026-12-16 Revision) fixes how the document is served and exported to `nestjs-project/openapi.json`, `.claude/rules/nestjs-controllers.md` / `nestjs-dtos.md` fix the annotations, and `test/openapi.e2e-spec.ts` ("matches the committed openapi.json") already fails the suite when the committed file drifts from the code. TD-01 constrains it only indirectly (whether `operationId` naming becomes part of the contract).
- `next-frontend/` — consumer of the contract. Covered by TD-01 (how the spec is turned into typed calls) and TD-02 (how the generated artifact is kept in sync). Today it has no API client and no fetch calls; the login screen is the first consumer.

---

## TD-01: FE↔BE Contract Sync — OpenAPI Codegen Strategy for the Frontend

**Scope:** Cross-layer

**Capability:** Telas de cadastro, login, confirmação de conta e recuperação de senha

**Context:** `.claude/rules/nestjs-controllers.md` declares the exported `openapi.json` "the contract consumed by the Next.js frontend", but no decision defines how the frontend consumes it. The Phase 02 screens are the first callers of `/auth/*` and `/users/me`; every later phase with UI inherits the choice. Cross-layer because some options make backend-side details (the `operationId` of each route, currently Nest's default `AuthController_register` style) part of the frontend's public API, and because the error envelope (`auth-backend/TD-07`/`TD-23`) and token transport (`auth-backend/TD-11`: access token in body, refresh in an HttpOnly cookie on `/auth`) must be typed and carried by whatever client is chosen. The spec is OpenAPI 3.0.0.

**Options:**

### Option A: Types only (`openapi-typescript`) + thin typed fetch (`openapi-fetch`)
- `openapi-typescript` turns `openapi.json` into one `.d.ts` file (`paths`, `components`); `openapi-fetch` is a small wrapper over native `fetch` whose calls are keyed by the REST path (`client.POST('/auth/login', { body })`) and return `{ data, error }` typed from the spec.
- Backend: nothing changes — calls are keyed by path + method, so `operationId` stays an internal detail.
- **Pros:** Generated output is types only (no runtime code to review); native `fetch` underneath fits Server Components and Server Actions; middleware (`onRequest`/`onResponse`) gives one place for the bearer header and the error envelope; `error` is typed from the documented 4xx responses (`ApiErrorEnvelope`).
- **Cons:** Call sites repeat path strings (type-checked, but no named functions); no generated mocks or React Query hooks — those would be hand-written if ever needed.

### Option B: Generated SDK with the Next.js client (`@hey-api/openapi-ts` + `@hey-api/client-next`)
- Generates types plus one function per operation and a client built for Next.js; runtime config (base URL, auth) goes through a `runtimeConfigPath` file.
- Backend: function names come from `operationId`, so readable names require the backend to set an `operationIdFactory` (otherwise `authControllerRegister`-style names leak into the frontend).
- **Pros:** Named functions per endpoint; client designed for both server and client environments in Next; optional plugins (Zod validators, TanStack Query).
- **Cons:** Larger generated surface committed to the frontend; adds a backend change to keep names stable — renaming a controller method silently renames the frontend API.

### Option C: Generated client with a custom fetch mutator (`orval`)
- Generates types and per-operation functions (optionally React Query/SWR hooks, Zod schemas, MSW mocks) that call a project-owned `customFetch` mutator.
- Backend: same `operationId` coupling as Option B.
- **Pros:** Richest feature set — MSW mocks help contract-first frontend work before an endpoint exists; full control of the fetch layer through the mutator.
- **Cons:** Most configuration and the largest generated output; features (hooks, mocks) beyond what the current screens need; same `operationId` coupling as B.

### Option D: Hand-written frontend types (no codegen)
- The frontend declares its own TypeScript types for requests, responses and the error envelope, mirroring `openapi.json` by hand.
- Backend: nothing changes.
- **Pros:** Zero new dependencies and no generation step.
- **Cons:** Drift is undetectable — a DTO change in the backend compiles fine in the frontend and fails at runtime; contradicts the rule that `openapi.json` *is* the contract.

**Recommendation:** **Option A** — it turns the existing `openapi.json` into a compile-time contract for `next-frontend/` without adding runtime generated code or making Nest's `operationId` naming part of the frontend API, and the native `fetch` underneath keeps Next 16 Server Components / Server Actions as the data-fetching path; B or C only pay off if named functions, generated hooks or MSW mocks become a real need.

**Decision:** A

**Libraries:** openapi-typescript, openapi-fetch

---

## TD-02: Frontend Codegen Sync — Keeping the Generated Contract in Step with `openapi.json`

**Scope:** Repo-wide

**Capability:** Telas de cadastro, login, confirmação de conta e recuperação de senha

**Context:** Backend-side drift (code vs committed `nestjs-project/openapi.json`) is already guarded by `test/openapi.e2e-spec.ts`. What is not guarded is the second hop: the artifact generated in `next-frontend/` (whatever TD-01 picks, except Option D) going stale after `npm run openapi:export`. The choice touches the frontend's npm scripts, its build, the Definition of Done checks and — once the frontend is containerized — the Compose/Docker build context, whose location is still open (`project-setup/TD-05`: Compose stays in `nestjs-project/` until `next-frontend/` is initialized; the `nestjs-api` container mounts only `nestjs-project/`). Depends on TD-01.

**Options:**

### Option A: Commit the generated file + a drift check in the frontend's checks
- An `api:generate` script writes the generated file (e.g. `next-frontend/lib/api/schema.d.ts`) from `../nestjs-project/openapi.json`; the file is committed. An `api:check` script regenerates to a temp path and fails on any diff; it runs with the frontend's lint/type-check, so it is part of the Definition of Done.
- **Pros:** The frontend type-checks and builds from its own tree (no sibling path needed at build or image time); drift is a failing check, mirroring the backend's e2e guard; changes to the contract show up in frontend diffs during review.
- **Cons:** Two steps after a backend change (`openapi:export`, then `api:generate`); the check needs both subprojects visible (host or a container mounting the repo root).

### Option B: Generate on the fly, not committed
- `predev`/`prebuild` (and a pre-type-check step) regenerate the file from `../nestjs-project/openapi.json`; the output is gitignored.
- **Pros:** The generated file can never be stale relative to the committed spec; nothing generated in diffs.
- **Cons:** Every frontend build depends on the sibling subproject — a frontend Docker image needs a build context that includes `nestjs-project/`, which pre-empts the open `project-setup/TD-05` decision; a fresh clone fails `tsc`/lint until generation runs.

### Option C: Commit the generated file, regenerate by convention only
- Same committed file and `api:generate` script as Option A, without an automated check; regenerating is a documented step after `openapi:export`.
- **Pros:** Simplest setup; no cross-subproject check to wire.
- **Cons:** Staleness is caught only when a call fails at runtime or in review — the same blind spot TD-01 Option D has, one hop later.

**Recommendation:** **Option A** — it keeps `next-frontend/` buildable on its own (leaving the Compose-location decision in `project-setup/TD-05` open) while making frontend drift a failing Definition-of-Done check, the same guarantee the backend already has through `test/openapi.e2e-spec.ts`.

**Decision:** A

---

## Decisions Summary

| ID | Scope | Decision | Recommendation | Choice |
|----|-------|----------|---------------|--------|
| TD-01 | Cross-layer | FE↔BE Contract Sync — OpenAPI Codegen Strategy | A (`openapi-typescript` + `openapi-fetch`) | A |
| TD-02 | Repo-wide | Frontend Codegen Sync with `openapi.json` | A (committed file + `api:check` drift check) | A |

---
scope_type: ad-hoc
related_phases: [1, 2]
status: decided
date: 2026-12-17
scope_description: "Typed, validated, single-source configuration layer for next-frontend (no scattered process.env reads), with the server/browser split Next.js imposes, plus the naming and .env layout of its environment variables — the frontend counterpart of config-system."
---

# Technical Decisions — Next.js Frontend Configuration System and Environment Variables

_Subprojects in scope:_

- `next-frontend/` — receives a single, validated, typed configuration source consumed by Server Components, Route Handlers (BFF), Server Actions, `instrumentation.ts`, the API client and the test runners. Covered by TD-01 to TD-05.
- `nestjs-project/` — no open decision. Its configuration is fixed by `config-system/TD-01`…`TD-05`, which this document mirrors where Next.js allows. `APP_FRONTEND_URL` (backend CORS origin, see `docs/frontend-backlog.md`) is unaffected.
- Root `compose.yml` — no open decision. It only `include`s the subproject Compose files; `next-frontend/compose.yml` interpolates no variables (Next.js reads `.env` itself from the bind-mounted directory).

_Relation to prior decisions:_ `config-system` (`docs/decisions/technical-decisions-config-system.md`) is the reference pattern: one validated reader of `process.env` (TD-01), prefix = namespace naming (TD-03), `.env` + `.env.example` + `.env.test` overlay (TD-04) and a lint rule against direct `process.env` reads (TD-05). Nothing there is reopened; this document decides how each idea translates to Next.js 16.

_Current state (why this research exists):_

- `lib/api/client.ts` reads `process.env.API_INTERNAL_URL` / `process.env.NEXT_PUBLIC_API_URL` directly, without validation: a missing value becomes `baseUrl: undefined` and only fails when a request is made.
- Next.js imposes a split the backend does not have: non-`NEXT_PUBLIC_` variables exist only on the server, and `NEXT_PUBLIC_*` values are **inlined at `next build`** — only literal `process.env.NEXT_PUBLIC_X` reads are replaced; dynamic lookups (`process.env[name]`, destructuring `process.env`) are not (bundled docs, `app/guides/environment-variables.md`).
- Vitest does not load `.env` (`testing-guide-next-frontend` → `references/gotchas.md`), so tests set values in the runner configs; `mocks/api-url.ts` in the guide reads `process.env.API_INTERNAL_URL` itself.
- The MSW flag for `instrumentation.ts` / Playwright still has no settled name (`references/external-systems.md`: "settled by the Install the test tooling task").
- Upcoming phases add variables (e.g. Phase 03's object-storage URL the browser streams from), so the organization should scale before that.

_Related open research:_ whether the browser keeps calling the API directly (and so whether `NEXT_PUBLIC_API_URL` survives) belongs to `next-frontend-typed-bff-contract`; the MSW wiring belongs to `next-frontend-msw-foundation`. TD-01 must support zero or more browser-exposed variables, so it does not depend on that outcome.

_Installed versions:_ `next` 16.5.1, `typescript` ^5, `@types/node` ^20. `zod` 4.6.7 is present only as a transitive dependency (via `eslint-config-next` and `shadcn`). Not installed: `@t3-oss/env-nextjs` (latest 0.13.11, peer `zod ^3.24 || ^4`), `server-only` (Next.js handles the import internally; the npm package's default export throws outside the `react-server` condition).

---

## TD-01: Single source of validated, typed config and the server/browser split

**Scope:** Frontend

**Capability:** Transversal — covers: "Projeto Next.js (frontend) (será criado depois, não agora) e Nest.js (backend) inicializados" (Fase 01); "Telas de cadastro, login, confirmação de conta e recuperação de senha" (Fase 02)

**Context:** Every server-side consumer (API client, Route Handlers, `instrumentation.ts`, the MSW URL helper) needs the same validated, typed values, and server values must never reach the browser bundle. Unlike `config-system/TD-01`, a single `getEnv()` cannot serve both sides: browser values only exist where literal `process.env.NEXT_PUBLIC_*` reads were inlined. The choice fixes the validation library and the shape every other TD builds on.

**Options:**

### Option A: `@t3-oss/env-nextjs` + `zod`
- One `env.ts` declares `server` and `client` schemas; `experimental__runtimeEnv` lists only the literal `NEXT_PUBLIC_*` reads; reading a server key in the browser calls `onInvalidAccess` (throws).
- **Pros:** the Next-specific split is handled by a maintained library; types inferred from the schemas; `emptyStringAsUndefined`; documented build-time validation for Next 16.
- **Cons:** two new dependencies, one pre-1.0 (0.13.x); server detection is `typeof window`, so jsdom component tests count as "client" and throw on server keys unless `isServer` is overridden; diverges from the backend's shape (`getEnv()`).

### Option B: Hand-written loaders with `zod`, one module per side
- `lib/env/server.ts` (`import "server-only"`) validates `process.env` once and exposes a memoized `getEnv()` like the backend; `lib/env/client.ts` validates an object built from literal `NEXT_PUBLIC_*` reads.
- **Pros:** mirrors `config-system/TD-01` (`loadEnv()` / `getEnv()`, one error listing every invalid key); importing server config from a Client Component is a **build error** via `server-only`, not a runtime throw; one dependency (`zod`).
- **Cons:** small glue code owned by the project; the literal-read list in `client.ts` is maintained by hand (same as A); `server-only` throws outside Next's bundler, so Vitest needs it aliased to an empty module.

### Option C: Same as B with Joi (the backend's library)
- Same two modules, validated with Joi schemas and hand-written interfaces, as in `nestjs-project/src/config/`.
- **Pros:** one validation library and mental model across the repo.
- **Cons:** Joi is not a frontend dependency and has no type inference (interface + `SchemaMap` by hand); the client schema would ship Joi to the browser bundle.

### Option D: `experimental.typedEnv` + direct `process.env` reads
- Next generates IntelliSense types in `.next/types` from the loaded `.env` files; code keeps reading `process.env`.
- **Pros:** zero dependencies, zero glue code.
- **Cons:** no validation and no fail-fast; types reflect whatever `.env` exists locally, only during development; contradicts the single-validated-source rule `config-system` established.

**Recommendation:** Option B — it reproduces the backend's `getEnv()` contract on the server, adds a compile-time guard (`server-only`) that is stronger than A's runtime throw, and avoids A's jsdom `isServer` trap in component tests; A is a close second if the team prefers a library over ~40 lines of owned loader code.

**Decision:** Option B — hand-written `zod` loaders: `lib/env/server.ts` (`server-only`, memoized `getEnv()`) + `lib/env/client.ts` (literal `NEXT_PUBLIC_*` reads).

**Renders in:** frontend-runtime

**Libraries:** zod, server-only

---

## TD-02: When configuration is validated (fail-fast point)

**Scope:** Frontend

**Capability:** Transversal — covers: "Ambiente de desenvolvimento local com todos os serviços via Docker Compose" (Fase 01); "Telas de cadastro, login, confirmação de conta e recuperação de senha" (Fase 02)

**Context:** Next.js evaluates modules lazily, so with TD-01 alone a missing `API_INTERNAL_URL` surfaces only on the first request that builds the API client. The contexts are `next dev`, `next build` (prerendering under `cacheComponents`), `next start`, Vitest and the Playwright `webServer`. `NEXT_PUBLIC_*` values are frozen at build time; server values can stay runtime-only. Depends on TD-01.

**Options:**

### Option A: At server startup, in `instrumentation.ts` `register()`
- `register()` (Node.js runtime) imports the env modules, so validation runs once before the server accepts requests; consumers still use the memoized accessors.
- **Pros:** `next dev` / `next start` fail before serving anything; server values stay runtime-only (one image can be promoted across environments); `instrumentation.ts` already exists in the plan for the MSW flag.
- **Cons:** `next build` does not fail on missing server-only values; a misconfigured `NEXT_PUBLIC_*` at build time is caught only when the server starts.

### Option B: At config load, by importing the env module in `next.config.ts`
- The pattern T3 Env documents for Next 16: `import "./env"` at the top of `next.config.ts`.
- **Pros:** `next dev`, `next build` and `next start` all fail immediately, including the browser values about to be inlined.
- **Cons:** `next build` then requires runtime-only server values (e.g. `API_INTERNAL_URL`) to exist at build time; `next.config.ts` loads outside the app bundler, so a module with `import "server-only"` (TD-01 B/C) throws there and would need a schema-only split.

### Option C: Lazily, on first access only
- The memoized accessor validates the first time any value is read; no extra wiring.
- **Pros:** simplest; tests and scripts get exactly what they read.
- **Cons:** a missing variable fails on the first request that needs it, not at boot — the same failure mode as today, just with a clearer message.

**Recommendation:** Option A — it gives fail-before-serving in dev and in the Playwright server without coupling `next build` to runtime-only values, and reuses the `instrumentation.ts` already planned for MSW; B fits only if the env modules avoid `server-only` (TD-01 Option A).

**Decision:** Option A — validated at server startup in `instrumentation.ts` `register()`.

**Renders in:** frontend-runtime

---

## TD-03: Environment variable naming convention and canonical variable set

**Scope:** Frontend

**Capability:** Transversal — covers: "Ambiente de desenvolvimento local com todos os serviços via Docker Compose" (Fase 01); "Telas de cadastro, login, confirmação de conta e recuperação de senha" (Fase 02)

**Context:** Variable names are a contract shared by the TD-01 schemas, `.env.example`, the `next-frontend/CLAUDE.md` "Environment Variables" table, the Vitest and Playwright configs and `instrumentation.ts`. Today there are two (`API_INTERNAL_URL`, `NEXT_PUBLIC_API_URL`); the MSW flag is next, and Phase 03 adds storage. `config-system/TD-03` fixed prefix = namespace for the backend.

**Options:**

### Option A: Prefix = namespace, behind Next's `NEXT_PUBLIC_` marker
- Same rule as the backend: `<NAMESPACE>_<KEY>`, with `NEXT_PUBLIC_` in front only for browser values (`API_INTERNAL_URL`, `NEXT_PUBLIC_API_URL`, the MSW flag inside the `API` namespace, e.g. `API_MOCK`; later `NEXT_PUBLIC_STORAGE_URL`). Platform names stay unprefixed (`NODE_ENV`, `NEXT_RUNTIME`).
- **Pros:** one naming rule across the repo; existing names already comply; "is it public?" is visible in the name; easy to grep per namespace.
- **Cons:** renames the guide's placeholder flag (`MOCK_API`).

### Option B: Free naming, documented in `.env.example` and the CLAUDE.md table
- Each variable is named when introduced; the documentation is the index.
- **Pros:** no rule to apply; no renames.
- **Cons:** names drift as phases add variables; frontend and backend follow different conventions.

**Recommendation:** Option A — the current variables already follow it, it extends `config-system/TD-03` to the frontend with the single Next-specific marker, and it settles the MSW flag name that `next-frontend-msw-foundation` will consume.

**Decision:** Option A — prefix = namespace behind `NEXT_PUBLIC_`; `NEXT_PUBLIC_API_URL` stays until `next-frontend-typed-bff-contract` decides the browser path; the MSW flag is `API_MOCK`.

---

## TD-04: `.env` files layout, test values and Compose integration

**Scope:** Repo-wide

**Capability:** Ambiente de desenvolvimento local com todos os serviços via Docker Compose (Fase 01)

**Context:** Today `next-frontend/` has `.env` (gitignored, created with `cp .env.example .env`) and `.env.example`; Next.js loads `.env` itself from the bind-mounted directory. Test runners need different values (fake API host, MSW flag on): Vitest does not load `.env`, and the testing guide currently puts them in `vitest.config.mts` `test.env` and `playwright.config.ts` `webServer.env`. Next.js natively loads `.env.test` only when `NODE_ENV=test` (`next dev` under Playwright runs as `development`). The backend uses a committed `.env.test` overlay (`config-system/TD-04`). Uses the names from TD-03.

**Options:**

### Option A: `.env` + `.env.example`; test values inline in the runner configs
- What the testing guide documents today: the fake host and MSW flag are literals in `vitest.config.mts` (`test.env`) and `playwright.config.ts` (`webServer.env`).
- **Pros:** already documented; test values sit next to the runner that uses them; no extra loading step.
- **Cons:** the same test values are repeated in two configs; differs from the backend's `.env.test` overlay.

### Option B: `.env` + `.env.example` + committed `.env.test` overlay
- `.env.test` holds the test values; Vitest loads it through `loadEnvConfig` from `@next/env` (Next's documented approach for test runners) and `playwright.config.ts` reads the same file to fill `webServer.env`.
- **Pros:** one source of test values for both runners; mirrors `config-system/TD-04`; Next loads `.env` files the same way in app and tests.
- **Cons:** `.gitignore` needs `!.env.test`; one loading step per runner config; the testing guide (`references/file-conventions.md`, `external-systems.md`) must be updated.

### Option C: Next's native model — committed `.env` defaults + gitignored `.env.local`
- Non-secret defaults are committed in `.env` (and `.env.test`); developers override in `.env.local`.
- **Pros:** Next's own convention; no `cp` step on first setup.
- **Cons:** inverts the repo convention (`.env` gitignored + `.env.example`) used by the backend and both setup docs; a frontend secret added later would need moving out of `.env`.

**Recommendation:** Option B — it gives both runners one source for test values and keeps the frontend aligned with the backend's `.env` + `.env.example` + `.env.test` layout; A is equally viable if keeping the testing guide unchanged matters more than removing two duplicated values.

**Decision:** Option B — `.env` + `.env.example` + committed `.env.test` overlay, loaded by Vitest and Playwright through `@next/env`.

**Libraries:** @next/env

---

## TD-05: Consumer access pattern and enforcement

**Scope:** Frontend

**Capability:** Transversal — covers: "Projeto Next.js (frontend) (será criado depois, não agora) e Nest.js (backend) inicializados" (Fase 01); "Telas de cadastro, login, confirmação de conta e recuperação de senha" (Fase 02)

**Context:** Once config is validated in one place (TD-01), the rule "do not read `process.env` directly" must hold as more code is added each phase. Some files legitimately read it: the env modules themselves, `instrumentation.ts` (`NEXT_RUNTIME`, a Next-defined variable) and the Vitest/Playwright configs. Depends on TD-01.

**Options:**

### Option A: Import from the env modules + ESLint rule
- Consumers import the TD-01 accessors; ESLint `no-restricted-properties` forbids `process.env` outside an allowlist (env modules, `instrumentation.ts`, runner configs), the same rule as `nestjs-project/eslint.config.mjs`.
- **Pros:** the invariant is checked by `npm run lint` (part of the Definition of Done); same enforcement as the backend.
- **Cons:** the allowlist must be maintained as new runner/config files appear.

### Option B: Convention only
- Same import pattern, documented in `next-frontend/CLAUDE.md`, no lint rule.
- **Pros:** no ESLint change.
- **Cons:** direct reads are caught only in review — the failure mode `lib/api/client.ts` shows today.

**Recommendation:** Option A — it turns the rule into a lint failure exactly as `config-system/TD-05` did for the backend, at the cost of a short allowlist.

**Decision:** Option A — import from the env modules + ESLint `no-restricted-properties` with an allowlist.

---

## Decisions Summary

| ID | Scope | Decision | Recommendation | Choice |
|----|-------|----------|---------------|--------|
| TD-01 | Frontend | Single source of validated config and server/browser split | B (hand-written `zod` loaders, `server-only` on the server module) | B (`zod` loaders + `server-only`) |
| TD-02 | Frontend | When configuration is validated | A (`instrumentation.ts` `register()`) | A (`register()`) |
| TD-03 | Frontend | Env var naming convention | A (prefix = namespace behind `NEXT_PUBLIC_`) | A (prefix = namespace; keeps `NEXT_PUBLIC_API_URL`; `API_MOCK`) |
| TD-04 | Repo-wide | `.env` layout, test values and Compose | B (committed `.env.test` overlay) | B (`.env.test` via `@next/env`) |
| TD-05 | Frontend | Consumer access and enforcement | A (env modules + ESLint rule) | A (env modules + ESLint) |

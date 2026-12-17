# task-next-frontend-config-system — Progress

**Status:** in_progress
**SIs:** 2/7 completed

### SI-1 — Módulos de env validados (Setup)
- **Status:** completed
- **Tests:** no tests (Setup SI — test tooling not installed); typecheck, build and eslint on `lib/env` pass
- **Observations:**
  - `clientEnv` and the `getEnv()` result are wrapped in `Object.freeze` and typed `Readonly<…>`, mirroring the backend's `loadEnv()`; `ServerEnv` is a module-private type inferred from the schema (no type is exported until a consumer needs one).
  - `/simplify` follow-up: zod stays in `client.ts` as TD-01 decided. Whenever a Client Component imports `clientEnv`, the bundle grows (~13–17 KB gzipped, estimate). Cheaper options: validate at build time, `new URL()`, or `zod/mini`. Worth revisiting when that first import exists.
  - Started the idle `next-frontend` container (`docker compose up -d next-frontend`) to run npm inside it; the dev server was not started. Compose warned about orphan containers (nestjs-api, db, mailpit) — the usual warning when compose runs from the subproject folder, nothing was changed.

### SI-2 — Validação fail-fast no boot do servidor (Setup)
- **Status:** completed
- **Tests:** no tests (Setup SI — test tooling not installed); typecheck, eslint on `instrumentation.ts` and `npm run build` with `API_INTERNAL_URL`/`API_MOCK` unset pass
- **Observations:**
  - `instrumentation.ts` is the TD-02 snippet byte-verbatim, at the project root (no `src/`), matching the bundled Next 16 instrumentation guide.
  - The build emits `.next/server/instrumentation.js` and a `lib/env/server` chunk that carries the "Invalid environment configuration" check, so the `server-only` import does not break the server bundle.
  - Boot ACs checked with `next start` on the build, at the user's request; every process started was killed afterwards.
    - Valid `.env`: the server boots with no error and `GET /login` returns 200. AC met.
    - `API_INTERNAL_URL=` (empty in the process env, since `@next/env` never overrides a variable already set and the container has no env of its own): `register()` throws `Invalid environment configuration: API_INTERNAL_URL (invalid_format)`. The log names the key and no value, and `GET /login` returns a generic `500`.
    - **AC deviation:** the server does **not** exit. Next 16.5 logs "Failed to prepare server" after printing "Ready", then keeps the process alive and answers `500` to every request. The plain `throw` from the TD-02 snippet gives "never serves", not "process exits". Pending user decision: accept it and revise the TD-02/AC wording, or add an explicit exit.
  - The container's PID 1 (`tail -f /dev/null`) does not reap child processes, so the killed `next-server` processes stay as `<defunct>` entries until the container restarts. They hold no port or memory.

### SI-3 — `next-frontend/lib/api/client.ts` → módulos de env validados
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-4 — Infra: overlay `.env.test` versionado
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-5 — Convenção de nomes no `.env.example` (Setup)
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-6 — Proibição de `process.env` direto via ESLint (Setup)
- **Status:** pending
- **Tests:** —
- **Observations:** none

### SI-7 — Docs e testing guide → convenção de nomes e módulos de env
- **Status:** pending
- **Tests:** —
- **Observations:** none

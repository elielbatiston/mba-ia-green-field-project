# task-next-frontend-config-system — Progress

**Status:** in_progress
**SIs:** 1/7 completed

### SI-1 — Módulos de env validados (Setup)
- **Status:** completed
- **Tests:** no tests (Setup SI — test tooling not installed); typecheck, build and eslint on `lib/env` pass
- **Observations:**
  - `clientEnv` and the `getEnv()` result are wrapped in `Object.freeze` and typed `Readonly<…>`, mirroring the backend's `loadEnv()`; `ServerEnv` is a module-private type inferred from the schema (no type is exported until a consumer needs one).
  - `/simplify` follow-up: zod stays in `client.ts` as TD-01 decided. Whenever a Client Component imports `clientEnv`, the bundle grows (~13–17 KB gzipped, estimate). Cheaper options: validate at build time, `new URL()`, or `zod/mini`. Worth revisiting when that first import exists.
  - Started the idle `next-frontend` container (`docker compose up -d next-frontend`) to run npm inside it; the dev server was not started. Compose warned about orphan containers (nestjs-api, db, mailpit) — the usual warning when compose runs from the subproject folder, nothing was changed.

### SI-2 — Validação fail-fast no boot do servidor (Setup)
- **Status:** pending
- **Tests:** —
- **Observations:** none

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

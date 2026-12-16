# task-openapi-docs-nestjs — Progress

**Status:** in_progress
**SIs:** 4/4 completed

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

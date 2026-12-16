---
kind: task
name: task-openapi-docs-nestjs
test_specs_aware: true
sources_mtime:
  docs/tasks/task-openapi-docs-nestjs/context.md: "2026-12-16 08:23:51.862035943 -0300"
  docs/tasks/task-openapi-docs-nestjs/library-refs.md: "2026-12-16 08:24:12.413698410 -0300"
  docs/decisions/technical-decisions-openapi-docs-nestjs.md: "2026-12-16 08:23:09.581673066 -0300"
  docs/decisions/technical-decisions-auth-backend.md: "2026-12-16 08:02:19.651378934 -0300"
  docs/phases/phase-02-auth-backend/context.md: "2026-12-16 07:54:25.004059108 -0300"
  .claude/skills/testing-guide-nestjs-project/SKILL.md: "2026-12-14 08:04:47.383478584 -0300"
---

# Task — OpenAPI Contract Consumption in next-frontend

## Objective

How next-frontend consumes the OpenAPI contract exported by nestjs-project (openapi.json → typed client/codegen) and how the generated frontend artifact stays in sync with it.

---

## Step Implementations

### SI-1 — Infra: instalar openapi-typescript e openapi-fetch

**Description:** Adiciona ao `next-frontend/` as duas bibliotecas da estratégia de consumo do contrato, antes de qualquer arquivo gerado ou cliente.

**Technical actions:**

1. Instalar `openapi-typescript` como devDependency em `next-frontend/` (`cd next-frontend && npm install -D openapi-typescript`) — gera só tipos, nenhum código de runtime (per `openapi-docs-nestjs/TD-01`)
2. Instalar `openapi-fetch` como dependency em `next-frontend/` (`cd next-frontend && npm install openapi-fetch`) — wrapper fino sobre `fetch` nativo, chamadas por path REST (per `openapi-docs-nestjs/TD-01`); conferir a versão instalada contra os trechos de `library-refs.md`

**Tests:** _(empty — Infra)_

**Dependencies:** none

**Acceptance criteria:**

- `next-frontend/package.json` lista `openapi-typescript` em `devDependencies` e `openapi-fetch` em `dependencies`, com versões fixadas pelo `package-lock.json`
- `cd next-frontend && npm run build` continua terminando com exit code 0

---

### SI-2 — Gerar os tipos do contrato a partir de openapi.json

**Description:** Transforma o `nestjs-project/openapi.json` commitado em um arquivo de tipos versionado no frontend, que vira o contrato em tempo de compilação.

**Technical actions:**

1. Adicionar o script `api:generate` em `next-frontend/package.json`: `openapi-typescript ../nestjs-project/openapi.json -o lib/api/schema.d.ts` (per `openapi-docs-nestjs/TD-01`, `openapi-docs-nestjs/TD-02`)
2. Rodar `npm run api:generate` e commitar `next-frontend/lib/api/schema.d.ts` — o arquivo gerado é versionado, não gitignored (per `openapi-docs-nestjs/TD-02`)

**Tests:** _(empty — generated types-only artifact; gated by the type-check AC)_

**Dependencies:** SI-1 — o CLI `openapi-typescript` precisa estar instalado

**Acceptance criteria:**

- `next-frontend/lib/api/schema.d.ts` existe, está commitado e exporta `paths` e `components`
- `paths` contém as rotas do contrato atual (`/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/confirm-email`, `/auth/resend-confirmation`, `/auth/forgot-password`, `/auth/reset-password`, `/users/me`, `/health`)
- `components["schemas"]["ApiErrorEnvelope"]` existe no arquivo gerado (envelope de erro de `auth-backend/TD-07` / `auth-backend/TD-23`)
- Rodar `npm run api:generate` duas vezes seguidas sem mudar `openapi.json` não produz diff no git

---

### SI-3 — Checagem de sincronia do contrato no frontend

**Description:** Faz o arquivo gerado ficar desatualizado em relação ao `openapi.json` virar uma checagem que falha, parte do Definition of Done do frontend, espelhando o guard do backend em `test/openapi.e2e-spec.ts`.

**Technical actions:**

1. Adicionar o script `api:check` em `next-frontend/package.json` usando `openapi-typescript ../nestjs-project/openapi.json -o lib/api/schema.d.ts --check` (per `openapi-docs-nestjs/TD-02`); confirmar na versão instalada que `--check` sai com código diferente de zero quando há drift — se não sair, regenerar para um caminho temporário e comparar com `lib/api/schema.d.ts`, falhando em qualquer diferença
2. Adicionar o script `typecheck` (`tsc --noEmit`) em `next-frontend/package.json`, para que type-check, `lint` e `api:check` formem os checks do frontend (per `openapi-docs-nestjs/TD-02`)
3. Documentar em `nestjs-project/CLAUDE.md` § "HTTP Setup and API Docs" o segundo passo após `npm run openapi:export`: rodar `npm run api:generate` em `next-frontend/` e commitar `openapi.json` e `lib/api/schema.d.ts` juntos (per `openapi-docs-nestjs/TD-02`)

**Tests:** _(empty — the `api:check` script is itself the drift guard; verified by the ACs below)_

**Dependencies:** SI-2 — a checagem compara contra o arquivo gerado e commitado

**Acceptance criteria:**

- Com `openapi.json` e `lib/api/schema.d.ts` em sincronia, `cd next-frontend && npm run api:check` termina com exit code 0
- Depois de alterar `nestjs-project/openapi.json` sem regenerar (por exemplo, a `description` de uma rota), `npm run api:check` termina com exit code diferente de zero
- Depois de rodar `npm run api:generate` sobre essa alteração, `npm run api:check` volta a terminar com exit code 0
- `cd next-frontend && npm run typecheck` termina com exit code 0
- `nestjs-project/CLAUDE.md` descreve a sequência `openapi:export` → `api:generate` após mudar uma rota ou DTO

---

### SI-4 — Módulo do cliente tipado

**Description:** Entrega o único ponto de entrada do frontend para a API, tipado pelos `paths` gerados, pronto para o primeiro consumidor. Nenhuma tela ou chamada passa a usá-lo nesta task (escopo esclarecido em AMB-1).

**Technical actions:**

1. Criar `next-frontend/lib/api/client.ts` exportando `apiClient = createClient<paths>({ baseUrl })` de `openapi-fetch`, com `paths` importado de `./schema` (per `openapi-docs-nestjs/TD-01`)
2. Ler `baseUrl` de `process.env.NEXT_PUBLIC_API_URL` e registrar a variável em `next-frontend/.env.example` com o valor de desenvolvimento `http://localhost:3000` (a API Nest exposta no host)
3. Exportar de `client.ts` o tipo `ApiErrorEnvelope = components["schemas"]["ApiErrorEnvelope"]`, para os consumidores tiparem o `error` das respostas 4xx (per `auth-backend/TD-07`, `auth-backend/TD-23`); middleware de bearer token e `credentials` do cookie de refresh (`auth-backend/TD-11`) ficam para o primeiro consumidor

**Tests:** _(empty — no frontend test runner or testing guide yet; gated by the type-check ACs below)_

**Dependencies:** SI-1 — `openapi-fetch` instalado; SI-2 — `schema.d.ts` gerado

**Acceptance criteria:**

- `next-frontend/lib/api/client.ts` exporta `apiClient` e `ApiErrorEnvelope`, e `cd next-frontend && npx tsc --noEmit` termina com exit code 0
- Uma chamada `apiClient.POST("/auth/login", { body: { email, password } })` compila, com `data` e `error` tipados a partir do contrato
- Uma chamada a um path que não existe em `openapi.json` (por exemplo, `apiClient.GET("/nao-existe")`) falha no type-check
- `next-frontend/.env.example` documenta `NEXT_PUBLIC_API_URL`
- Nenhum arquivo em `next-frontend/app/` ou `next-frontend/components/` importa `lib/api/client.ts` ao fim da task

---

## Dependency Map

```
SI-1 (root)
└── SI-2 — depends on SI-1 (o CLI openapi-typescript gera schema.d.ts)
    ├── SI-3 — depends on SI-2 (api:check compara contra o schema.d.ts commitado)
    └── SI-4 — depends on SI-1 + SI-2 (cliente usa openapi-fetch e os paths gerados)
```

---

## Deliverables

- [ ] SI-1 — Infra: instalar openapi-typescript e openapi-fetch
- [ ] SI-2 — Gerar os tipos do contrato a partir de openapi.json
- [ ] SI-3 — Checagem de sincronia do contrato no frontend
- [ ] SI-4 — Módulo do cliente tipado

**Full test suites:**

- [ ] Contrato do backend inalterado e em sincronia (`cd nestjs-project && docker compose exec nestjs-api npm run test:e2e`)
- [ ] Contrato do frontend em sincronia (`cd next-frontend && npm run api:check`)
- [ ] Type/compilation checks pass (`cd next-frontend && npm run typecheck`)
- [ ] Lint passes (`cd next-frontend && npm run lint`)
- [ ] Project builds successfully (`cd next-frontend && npm run build`)

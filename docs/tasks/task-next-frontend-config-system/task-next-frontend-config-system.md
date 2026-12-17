---
kind: task
name: task-next-frontend-config-system
test_specs_aware: true
sources_mtime:
  docs/tasks/task-next-frontend-config-system/context.md: "2026-12-17 08:02:47.289058027 -0300"
  docs/tasks/task-next-frontend-config-system/library-refs.md: "2026-12-17 08:03:14.846284750 -0300"
  docs/decisions/technical-decisions-next-frontend-config-system.md: "2026-12-17 08:02:12.712810707 -0300"
  docs/decisions/technical-decisions-config-system.md: "2026-12-16 07:54:25.003059076 -0300"
  docs/decisions/technical-decisions-openapi-docs-nestjs.md: "2026-12-16 08:23:09.581673066 -0300"
  docs/decisions/technical-decisions-project-setup.md: "2026-12-16 13:10:35.465537887 -0300"
  docs/phases/phase-02-auth-backend/context.md: "2026-12-16 07:54:25.004059108 -0300"
  .claude/skills/testing-guide-next-frontend/SKILL.md: "2026-12-16 13:55:17.559607103 -0300"
---

# Next.js Frontend Configuration System and Environment Variables

## Objective

Typed, validated, single-source configuration layer for next-frontend (no scattered process.env reads), with the server/browser split Next.js imposes, plus the naming and .env layout of its environment variables — the frontend counterpart of config-system.

---

## Step Implementations

### SI-1 — Módulos de env validados (Setup)

**Frontend Runtime spec:** see `## Technical Specifications` → `### Frontend Runtime` → `#### next-frontend-config-system/TD-01 — Single source of validated, typed config and the server/browser split`

**Description:** Cria a fonte única de configuração validada e tipada do `next-frontend`, um módulo por lado (servidor e browser), com o conjunto canônico de variáveis do namespace `API`.

**Technical actions:**

1. Instalar `zod` (`^4.6.7`) e `server-only` (`^0.0.1`) como `dependencies` em `next-frontend/package.json`, dentro do container (`docker compose exec next-frontend npm install …`) (per `next-frontend-config-system/TD-01`).
2. Criar `next-frontend/lib/env/server.ts` com o Setup snippet byte-verbatim: `import "server-only"`, `serverEnvSchema` com `API_INTERNAL_URL: z.url()` e `API_MOCK: z.stringbool().default(false)`, e `getEnv()` memoizado que faz `safeParse(process.env)` uma vez e lança um único `Error` listando `path` + `code` de cada issue, sem valores (per `next-frontend-config-system/TD-01`, `next-frontend-config-system/TD-03`; espelha `config-system/TD-01`).
3. Criar `next-frontend/lib/env/client.ts` com `clientEnvSchema` (`NEXT_PUBLIC_API_URL: z.url()`) e `clientEnv` construído a partir da leitura literal `process.env.NEXT_PUBLIC_API_URL` — nunca `process.env[name]` nem desestruturação (per `next-frontend-config-system/TD-01`; ver `library-refs.md` → zod e server-only).

**Tests:** _(empty — Setup SI; test tooling not installed yet, see docs/frontend-backlog.md → "Install the test tooling")_

**Dependencies:** —

**Acceptance criteria:**

- `next-frontend/package.json` lista `zod` e `server-only` em `dependencies`.
- `getEnv()` tem tipo de retorno com `API_INTERNAL_URL: string` e `API_MOCK: boolean` (inferido do schema), verificado por `npm run typecheck`.
- `lib/env/client.ts` só lê `process.env.NEXT_PUBLIC_*` em forma literal (`grep -n 'process.env\[' next-frontend/lib/env` não retorna nada).
- `npm run build` termina com sucesso.

---

### SI-2 — Validação fail-fast no boot do servidor (Setup)

**Frontend Runtime spec:** see `## Technical Specifications` → `### Frontend Runtime` → `#### next-frontend-config-system/TD-02 — When configuration is validated (fail-fast point)`

**Description:** Faz o servidor Next validar toda a configuração antes de atender o primeiro request, sem acoplar `next build` a valores que só existem em runtime.

**Technical actions:**

1. Criar `next-frontend/instrumentation.ts` com o Setup snippet byte-verbatim: `register()` que, sob `process.env.NEXT_RUNTIME === "nodejs"`, importa dinamicamente `./lib/env/server`, chama `getEnv()` e importa `./lib/env/client` (per `next-frontend-config-system/TD-02`).
2. Não iniciar MSW aqui — o ramo `getEnv().API_MOCK` é escopo de `next-frontend-msw-foundation` (per `next-frontend-config-system/TD-03`).

**Tests:** _(empty — Setup SI; register() only runs at server boot and test tooling is not installed)_

**Dependencies:** SI-1 (o `register()` importa `lib/env/server.ts` e `lib/env/client.ts`)

**Acceptance criteria:**

- Com `API_INTERNAL_URL` ausente do ambiente, o servidor Next encerra no boot com um erro que cita `API_INTERNAL_URL` e não mostra nenhum valor de variável.
- Com o `.env` válido, o servidor sobe e `GET /login` responde `200`.
- `npm run build` termina com sucesso sem `API_INTERNAL_URL` no ambiente de build.

---

### SI-3 — `next-frontend/lib/api/client.ts` → módulos de env validados

**Frontend Runtime spec:** see `## Technical Specifications` → `### Frontend Runtime` → `#### next-frontend-config-system/TD-01 — Single source of validated, typed config and the server/browser split` → Migração row for `next-frontend/lib/api/client.ts`

**Description:** Tira a leitura direta e sem validação de `process.env` do cliente tipado da API, deixando-o como um módulo server-only alimentado por `getEnv()`.

**Technical actions:**

1. Ler `next-frontend/lib/api/client.ts` → hoje escolhe `process.env.API_INTERNAL_URL` ou `process.env.NEXT_PUBLIC_API_URL` por `typeof window` (per `next-frontend-config-system/TD-01`, Migração "Current behavior").
2. Refatorar para `baseUrl = getEnv().API_INTERNAL_URL` importando de `@/lib/env/server`; remover o ramo `typeof window` e a leitura de `NEXT_PUBLIC_API_URL` — o módulo passa a ser server-only pelo import transitivo de `server-only` (per `next-frontend-config-system/TD-01`, `next-frontend-config-system/TD-05`).
3. Manter a exportação `apiClient = createClient<paths>({ baseUrl })` com o mesmo nome e tipo; um cliente para o browser fica para `next-frontend-typed-bff-contract`.

**Tests:** _(empty — test tooling not installed; BFF integration tests with MSW arrive with next-frontend-msw-foundation)_

**Dependencies:** SI-1

**Acceptance criteria:**

- `grep -n 'process.env' next-frontend/lib/api/client.ts` não retorna nada.
- `grep -n 'typeof window' next-frontend/lib/api/client.ts` não retorna nada.
- `apiClient` continua exportado com o tipo `Client<paths>` (`npm run typecheck` passa).
- Importar `@/lib/api/client` a partir de um arquivo `"use client"` faz `npm run build` falhar com o erro de `server-only`.
- `npm run api:check` e `npm run build` terminam com sucesso.

---

### SI-4 — Infra: overlay `.env.test` versionado

**Description:** Cria o overlay de ambiente de teste versionado, que os runners de teste vão carregar via `@next/env`, com hosts falsos para a API nunca ser alcançada.

**Technical actions:**

1. Criar `next-frontend/.env.test` com o conjunto canônico do namespace `API`: `API_INTERNAL_URL=http://api.test`, `NEXT_PUBLIC_API_URL=http://api.test`, `API_MOCK=true` — sem nenhum segredo (per `next-frontend-config-system/TD-04`, `next-frontend-config-system/TD-03`).
2. Adicionar `!.env.test` ao `next-frontend/.gitignore`, ao lado de `!.env.example`, para o arquivo ser versionado (per `next-frontend-config-system/TD-04`).
3. Não criar `vitest.config.mts` nem `playwright.config.ts` — o carregamento por `loadEnvConfig` do `@next/env` (default import, modo `test` quando `NODE_ENV=test`) pertence à tarefa "Install the test tooling" de `docs/frontend-backlog.md`; ver `library-refs.md` → @next/env (per `next-frontend-config-system/TD-04`).

**Tests:** _(empty — Infra)_

**Dependencies:** SI-1 (as chaves do overlay espelham os schemas de `lib/env/*`)

**Acceptance criteria:**

- `git check-ignore next-frontend/.env.test` não retorna nada (o arquivo é rastreável), e `git check-ignore next-frontend/.env` continua retornando o caminho.
- `.env.test` contém exatamente as chaves dos schemas de `lib/env/server.ts` e `lib/env/client.ts`, e nenhuma URL com `localhost`, `nestjs-api` ou a porta `3000`.
- Os valores de `.env.test` passam nos schemas: `getEnv()` com essa fonte devolve `API_MOCK === true`.

---

### SI-5 — Convenção de nomes no `.env.example` (Setup)

**Frontend Runtime spec:** see `## Technical Specifications` → `### Frontend Runtime` → `#### next-frontend-config-system/TD-03 — Environment variable naming convention and canonical variable set` (Setup + Migração row for `next-frontend/.env.example`)

**Description:** Publica o conjunto canônico de variáveis do `next-frontend` no `.env.example`, agrupado pelo namespace `API` e incluindo a flag do MSW.

**Technical actions:**

1. Reescrever `next-frontend/.env.example` com o Setup snippet byte-verbatim: comentário do namespace `API`, `API_INTERNAL_URL=http://nestjs-api:3000`, `API_MOCK=false`, `NEXT_PUBLIC_API_URL=http://localhost:3000` (per `next-frontend-config-system/TD-03`; `NEXT_PUBLIC_API_URL` usa `localhost` por ser a URL vista pelo browser do host).
2. Acrescentar `API_MOCK=false` ao `next-frontend/.env` local do desenvolvedor, se ele existir, sem alterar os demais valores (o arquivo não é versionado).

**Tests:** _(empty — Setup SI; config file only, gated by the key-parity AC)_

**Dependencies:** SI-1

**Acceptance criteria:**

- O conjunto de chaves de `.env.example` é igual ao conjunto de chaves dos schemas de `lib/env/server.ts` e `lib/env/client.ts`.
- Depois de `cp .env.example .env`, o servidor Next sobe sem erro de configuração.
- `API_INTERNAL_URL` em `.env.example` usa o nome de serviço do Compose (`nestjs-api`), não `localhost`.

---

### SI-6 — Proibição de `process.env` direto via ESLint (Setup)

**Frontend Runtime spec:** see `## Technical Specifications` → `### Frontend Runtime` → `#### next-frontend-config-system/TD-05 — Consumer access pattern and enforcement` (Setup + Migração row for `next-frontend/eslint.config.mjs`)

**Description:** Torna a regra "configuração só pelos módulos de env" uma falha de lint, espelhando o `config-system/TD-05` do backend.

**Technical actions:**

1. Adicionar a `next-frontend/eslint.config.mjs` o Setup snippet byte-verbatim: bloco com `no-restricted-properties` (`object: "process"`, `property: "env"`) e a mensagem que aponta para `getEnv()` / `clientEnv` (per `next-frontend-config-system/TD-05`).
2. Adicionar, depois desse bloco, o bloco de allowlist com `files: ["lib/env/**", "instrumentation.ts", "vitest.config.mts", "vitest.setup.*.ts", "playwright.config.ts"]` desligando a regra (per `next-frontend-config-system/TD-05`).

**Tests:** _(empty — Setup SI; the rule is exercised by npm run lint, gated by the ACs)_

**Dependencies:** SI-1, SI-2, SI-3 (o lint só passa depois que o único leitor fora da allowlist, `lib/api/client.ts`, foi migrado)

**Acceptance criteria:**

- `npm run lint` passa em todo o `next-frontend`.
- Um `process.env.X` temporário em um arquivo de `components/` faz `npm run lint` falhar citando `no-restricted-properties` e a mensagem da regra.
- `lib/env/server.ts`, `lib/env/client.ts` e `instrumentation.ts` leem `process.env` sem erro de lint.

---

### SI-7 — Docs e testing guide → convenção de nomes e módulos de env

**Frontend Runtime spec:** see `## Technical Specifications` → `### Frontend Runtime` → `#### next-frontend-config-system/TD-03 — Environment variable naming convention and canonical variable set` → Migração rows for `next-frontend/CLAUDE.md` and the testing-guide references

**Description:** Alinha a documentação do `next-frontend` e o testing guide ao sistema de configuração entregue, para que as próximas tarefas (`next-frontend-msw-foundation`, tooling de testes) partam dos nomes e arquivos decididos.

**Technical actions:**

1. Atualizar a seção "Environment Variables" de `next-frontend/CLAUDE.md`: adicionar a linha de `API_MOCK`; trocar a frase sobre `typeof window` por uma descrição de `lib/env/server.ts` (`getEnv()`, server-only), `lib/env/client.ts` (`clientEnv`, leituras literais) e da regra `<NAMESPACE>_<KEY>` com `NEXT_PUBLIC_` só para o browser; citar `.env.test` como versionado (per `next-frontend-config-system/TD-03`, `next-frontend-config-system/TD-04`, `next-frontend-config-system/TD-05`).
2. Em `.claude/skills/testing-guide-next-frontend/references/external-systems.md`: renomear `MOCK_API` para `API_MOCK`, trocar `process.env.MOCK_API === "1"` pela leitura de `getEnv().API_MOCK` dentro do `register()`, e trocar a orientação de `test.env` do Vitest por "carregar `.env.test` com `loadEnvConfig` do `@next/env`" (per `next-frontend-config-system/TD-03`, `next-frontend-config-system/TD-04`).
3. Em `.claude/skills/testing-guide-next-frontend/references/file-conventions.md`: trocar `MOCK_API: "1"` no exemplo de `webServer.env` pelos valores carregados de `.env.test` (`API_MOCK`, `API_INTERNAL_URL`) (per `next-frontend-config-system/TD-03`, `next-frontend-config-system/TD-04`).
4. Em `.claude/skills/testing-guide-next-frontend/references/gotchas.md`: trocar "Set it in `test.env`" por "o Vitest carrega `.env.test` via `@next/env`" (per `next-frontend-config-system/TD-04`).
5. Em `docs/frontend-backlog.md`, no item "Install the test tooling": registrar que os configs de Vitest/Playwright devem carregar `.env.test` via `@next/env`, aliasar `server-only` para um módulo vazio no Vitest, e cobrir `getEnv()` com testes unit (válido, chave ausente sem vazar valor, `API_MOCK="false"` → `false`) (per `next-frontend-config-system/TD-01`, `next-frontend-config-system/TD-04`).

**Tests:** _(empty — documentation only)_

**Dependencies:** SI-2, SI-4, SI-5, SI-6 (a documentação descreve os arquivos e a regra já entregues)

**Acceptance criteria:**

- `grep -rn 'MOCK_API' next-frontend .claude/skills/testing-guide-next-frontend --exclude-dir=node_modules` não retorna nada.
- `grep -rn 'test\.env' .claude/skills/testing-guide-next-frontend` não retorna nada.
- A tabela "Environment Variables" de `next-frontend/CLAUDE.md` lista exatamente as chaves de `.env.example`.
- O item "Install the test tooling" de `docs/frontend-backlog.md` cita `.env.test`, o alias de `server-only` e os testes unit de `getEnv()`.

---

## Technical Specifications

### Frontend Runtime

#### next-frontend-config-system/TD-01 — Single source of validated, typed config and the server/browser split

**Pattern:** Option B — hand-written `zod` loaders, one module per side: it reproduces the backend's `getEnv()` contract on the server, adds a compile-time guard (`server-only`) that is stronger than A's runtime throw, and avoids A's jsdom `isServer` trap in component tests.

**Setup:**

```ts
// next-frontend/lib/env/server.ts
import "server-only";

const serverEnvSchema = z.object({
  API_INTERNAL_URL: z.url(),
  API_MOCK: z.stringbool().default(false),
});

// getEnv(): Readonly<ServerEnv> — memoized; serverEnvSchema.safeParse(process.env) once;
// on failure throws one Error listing `path` + `code` of every issue, never the values.

// next-frontend/lib/env/client.ts
const clientEnvSchema = z.object({ NEXT_PUBLIC_API_URL: z.url() });
export const clientEnv = clientEnvSchema.parse({
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL, // literal read — inlined by `next build`
});
```

- `API_MOCK` usa `z.stringbool()`, nunca `z.coerce.boolean()` (`Boolean("false") === true`) — ver `library-refs.md` → zod.
- `lib/env/client.ts` lista cada `NEXT_PUBLIC_*` como leitura literal; nunca `process.env[name]` nem desestruturação de `process.env` (não é inlined).
- A mensagem de erro espelha `loadEnv()` do backend (`config-system/TD-01`): só chaves e códigos de regra, porque valores podem ser segredos.

**Aplicação:** (`ui_in_scope: logic-only` — referências por arquivo/capacidade)

- **Adota o padrão:** todo código server-side que lê configuração — `lib/api/client.ts`, futuros Route Handlers (`app/**/route.ts`), Server Actions, Server Components, `instrumentation.ts` e o helper de URL do fake API (`mocks/`, a criar em `next-frontend-msw-foundation`) leem via `getEnv()`; código que roda no browser lê só `clientEnv`.
- **Exclui / fronteiras:**
  - `next.config.ts` — carregado fora do bundler do Next; o import de `server-only` lança erro ali (por isso TD-02 valida em `register()`).
  - `vitest.config.mts`, `playwright.config.ts` — carregam `.env.test` via `@next/env` (TD-04) e passam valores ao runner; não importam os módulos de env.
  - `process.env.NEXT_RUNTIME` em `instrumentation.ts` — variável definida pelo Next, não configuração do app.

**Migração:**

| File | Current behavior | Required change | Owning SI |
|------|-----------------|-----------------|-----------|
| `next-frontend/lib/api/client.ts` | Lê `process.env.API_INTERNAL_URL` / `process.env.NEXT_PUBLIC_API_URL` sem validação, escolhendo por `typeof window` | `baseUrl` vem de `getEnv().API_INTERNAL_URL`; o import de `lib/env/server.ts` torna o módulo server-only, então o ramo do browser sai (hoje não há nenhum consumidor de `apiClient`). Um eventual cliente no browser usaria `clientEnv` e fica para `next-frontend-typed-bff-contract` | SI-3 |

**Verificação:**

- **Unit:** adiado — o stack de testes não está instalado (`docs/frontend-backlog.md` → "Install the test tooling"). Quando estiver: `getEnv()` com fonte válida devolve valores tipados (`API_MOCK` booleano); com `API_INTERNAL_URL` ausente ou inválida lança um erro que cita a chave e não o valor; `API_MOCK="false"` → `false`. Exige alias de `server-only` para módulo vazio no Vitest.
- **Integration:** `npm run typecheck` e `npm run build` passam; importar `lib/env/server.ts` de um Client Component quebra o `next build` (checagem manual, revertida em seguida).
- **E2E:** _não se aplica — sem superfície de UI nesta task._
- **Regression guards:** `npm run api:check`, `npm run typecheck`, `npm run lint` e `npm run build` continuam passando.

#### next-frontend-config-system/TD-02 — When configuration is validated (fail-fast point)

**Pattern:** Option A — validated at server startup in `instrumentation.ts` `register()`: it gives fail-before-serving in dev and in the Playwright server without coupling `next build` to runtime-only values, and reuses the `instrumentation.ts` already planned for MSW.

**Setup:**

```ts
// next-frontend/instrumentation.ts
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getEnv } = await import("./lib/env/server");
    getEnv();
    await import("./lib/env/client");
  }
}
```

- Imports dentro de `register()` (padrão da doc de instrumentation do Next 16), condicionados a `NEXT_RUNTIME === "nodejs"`.
- `next-frontend-msw-foundation` estende este mesmo `register()` com o ramo `getEnv().API_MOCK`; esta task não inicia MSW.

**Aplicação:** (`ui_in_scope: logic-only`)

- **Adota o padrão:** `next dev`, `next start` e o `webServer` do Playwright — falham antes de servir qualquer request quando a config é inválida.
- **Exclui / fronteiras:**
  - `next build` — não valida variáveis de servidor (ficam só de runtime); `NEXT_PUBLIC_*` são inlined com o valor do ambiente do build.
  - Vitest — não executa `instrumentation.ts`; a validação acontece no primeiro `getEnv()` (memoizado).

**Migração:**

_No existing files require refactor — Setup SI is the only application of this pattern in the current phase._

**Verificação:**

- **Unit:** _não se aplica — `register()` só tem efeito no boot do servidor._
- **Integration:** com `API_INTERNAL_URL` removida do ambiente, `npm run dev` falha no boot com a mensagem do loader citando a chave; com o `.env` válido, `curl -I http://localhost:4000/login` responde `200` (o boot não lança o erro de `server-only`).
- **E2E:** _não se aplica nesta task (Playwright não instalado)._
- **Regression guards:** `npm run build` passa sem `API_INTERNAL_URL` no ambiente de build.

#### next-frontend-config-system/TD-03 — Environment variable naming convention and canonical variable set

**Pattern:** Option A — prefix = namespace behind `NEXT_PUBLIC_`: the current variables already follow it, it extends `config-system/TD-03` to the frontend with the single Next-specific marker, and it settles the MSW flag name that `next-frontend-msw-foundation` will consume.

**Setup:**

```dotenv
# next-frontend/.env.example — namespace `API`
API_INTERNAL_URL=http://nestjs-api:3000
API_MOCK=false
NEXT_PUBLIC_API_URL=http://localhost:3000
```

- Regra: `<NAMESPACE>_<KEY>`; `NEXT_PUBLIC_` vai na frente só de valores do browser; nomes de plataforma ficam sem prefixo (`NODE_ENV`, `NEXT_RUNTIME`).
- `NEXT_PUBLIC_API_URL` permanece até `next-frontend-typed-bff-contract` decidir o caminho do browser; a flag do MSW é `API_MOCK`.

**Aplicação:** (`ui_in_scope: logic-only`)

- **Adota o padrão:** toda variável nova do `next-frontend` (ex.: a URL do object storage da Fase 03 seria `NEXT_PUBLIC_STORAGE_URL`), os schemas do TD-01, `.env.example`, `.env.test` (TD-04) e a tabela "Environment Variables" de `next-frontend/CLAUDE.md`.
- **Exclui / fronteiras:** variáveis definidas pelo Next/Node (`NODE_ENV`, `NEXT_RUNTIME`).

**Migração:**

| File | Current behavior | Required change | Owning SI |
|------|-----------------|-----------------|-----------|
| `next-frontend/.env.example` | Lista `NEXT_PUBLIC_API_URL` e `API_INTERNAL_URL` | Agrupa pelo namespace `API` e adiciona `API_MOCK=false` | SI-5 |
| `next-frontend/CLAUDE.md` | Tabela "Environment Variables" sem `API_MOCK`; diz que `lib/api/client.ts` escolhe a URL por `typeof window` | Adiciona `API_MOCK`, descreve a regra de nomes e os módulos `lib/env/*` | SI-7 |
| `.claude/skills/testing-guide-next-frontend/references/external-systems.md`, `references/file-conventions.md` | Usam o placeholder `MOCK_API` | Renomeiam para `API_MOCK` | SI-7 |

**Verificação:**

- **Unit:** _não se aplica._
- **Integration:** toda chave dos schemas de `lib/env/*` aparece em `.env.example` e vice-versa; `grep -rn MOCK_API next-frontend .claude/skills/testing-guide-next-frontend` não retorna nada.
- **E2E:** _não se aplica._
- **Regression guards:** o `.env` local continua válido para o loader depois de `cp .env.example .env`.

#### next-frontend-config-system/TD-05 — Consumer access pattern and enforcement

**Pattern:** Option A — import from the env modules + ESLint `no-restricted-properties` with an allowlist: it turns the rule into a lint failure exactly as `config-system/TD-05` did for the backend, at the cost of a short allowlist.

**Setup:**

```js
// next-frontend/eslint.config.mjs
{
  rules: {
    "no-restricted-properties": ["error", {
      object: "process",
      property: "env",
      message: "Do not read process.env directly. Use getEnv() from lib/env/server.ts or clientEnv from lib/env/client.ts.",
    }],
  },
},
{
  files: ["lib/env/**", "instrumentation.ts", "vitest.config.mts", "vitest.setup.*.ts", "playwright.config.ts"],
  rules: { "no-restricted-properties": "off" },
},
```

**Aplicação:** (`ui_in_scope: logic-only`)

- **Adota o padrão:** todo `.ts`/`.tsx` de `next-frontend/` (app, components, lib, mocks, testes).
- **Exclui / fronteiras:** a allowlist acima — os módulos de env (únicos leitores de configuração), `instrumentation.ts` (`NEXT_RUNTIME`) e os configs/setup dos runners de teste (TD-04). Entradas de arquivos que ainda não existem (`vitest.*`, `playwright.config.ts`) já ficam na allowlist para a task de tooling de testes.

**Migração:**

| File | Current behavior | Required change | Owning SI |
|------|-----------------|-----------------|-----------|
| `next-frontend/eslint.config.mjs` | Só `nextVitals` + `nextTs` | Adiciona a regra e o bloco de allowlist | SI-6 |
| `next-frontend/lib/api/client.ts` | Lê `process.env` direto | Coberto pela migração do TD-01 | SI-3 |

**Verificação:**

- **Unit:** _não se aplica._
- **Integration:** `npm run lint` passa; um `process.env.X` temporário em `components/` faz o lint falhar com a mensagem da regra (checagem manual, revertida em seguida).
- **E2E:** _não se aplica._
- **Regression guards:** `npm run lint` continua passando em todos os arquivos existentes.

---

## Dependency Map

```
SI-1 (root — módulos de env)
├── SI-2 — depends on SI-1 (register() importa lib/env/*)
├── SI-3 — depends on SI-1 (client.ts passa a usar getEnv())
├── SI-4 — depends on SI-1 (.env.test espelha as chaves dos schemas)
├── SI-5 — depends on SI-1 (.env.example espelha as chaves dos schemas)
└── SI-6 — depends on SI-1, SI-2, SI-3 (o lint só passa com client.ts migrado)
    └── SI-7 — depends on SI-2, SI-4, SI-5, SI-6 (docs descrevem o estado final)
```

---

## Deliverables

- [ ] SI-1 — Módulos de env validados (Setup)
- [ ] SI-2 — Validação fail-fast no boot do servidor (Setup)
- [ ] SI-3 — `next-frontend/lib/api/client.ts` → módulos de env validados
- [ ] SI-4 — Infra: overlay `.env.test` versionado
- [ ] SI-5 — Convenção de nomes no `.env.example` (Setup)
- [ ] SI-6 — Proibição de `process.env` direto via ESLint (Setup)
- [ ] SI-7 — Docs e testing guide → convenção de nomes e módulos de env

**Full test suites:**

- [ ] Contract in sync (`docker compose exec next-frontend npm run api:check`)
- [ ] Type/compilation checks pass (`docker compose exec next-frontend npm run typecheck`)
- [ ] Lint passes (`docker compose exec next-frontend npm run lint`)
- [ ] Project builds successfully (`docker compose exec next-frontend npm run build`)
- [ ] Frontend tests: _no test runner installed yet — the env-loader unit tests are recorded in `docs/frontend-backlog.md` → "Install the test tooling" (SI-7)_

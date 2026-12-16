---
kind: task
name: task-openapi-docs-nestjs
test_specs_aware: true
sources_mtime:
  docs/tasks/task-openapi-docs-nestjs/context.md: "2026-12-16 09:24:29.998743690 -0300"
  docs/tasks/task-openapi-docs-nestjs/library-refs.md: "2026-12-16 08:24:12.413698410 -0300"
  docs/decisions/technical-decisions-openapi-docs-nestjs.md: "2026-12-16 08:23:09.581673066 -0300"
  docs/decisions/technical-decisions-auth-backend.md: "2026-12-16 08:59:19.717946461 -0300"
  docs/decisions/technical-decisions-openapi-spec-detail.md: "2026-12-16 09:18:37.761420861 -0300"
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

### SI-5 — Decorator de resposta de erro com enum de códigos

**Description:** Cria o decorator que documenta uma resposta de erro com o envelope compartilhado e um `enum` próprio em `error`, para o frontend poder fazer `switch` exaustivo nos códigos de cada endpoint. Appended by /plan-build append-mode on 2026-12-16 (openapi-spec-detail/TD-01; auth-backend/TD-28 Revision 2026-12-16).

**Technical actions:**

1. Criar `nestjs-project/src/common/openapi/api-error-response.decorator.ts` exportando `ApiErrorResponse(status, codes, description?)`, que aplica `@ApiResponse({ status, description, schema: { allOf: [{ $ref: getSchemaPath(ApiErrorEnvelope) }, { properties: { error: { type: 'string', enum: [...] } } }] } })` (per `openapi-spec-detail/TD-01`; API em `docs/tasks/task-openapi-spec-detail/library-refs.md` § `ApiResponse` / `getSchemaPath`)
2. Os códigos de domínio vêm das classes que estendem `DomainException` (o `code` de cada classe), não de strings repetidas; os códigos fora do domínio — `VALIDATION_ERROR` (`ValidationException`) e `HttpStatus[status]` do filtro de `HttpException` (ex.: `TOO_MANY_REQUESTS`) — entram como constantes exportadas de um único lugar em `src/common/` (per `openapi-spec-detail/TD-01`, `auth-backend/TD-07`, `auth-backend/TD-23`). Se ler o `code` exigir instanciar a exceção, expor o código como membro `static` da classe sem mudar o corpo de erro produzido pelos filtros
3. Quando `description` não for passada, usar a lista de códigos como texto, mantendo a descrição atual das respostas

**Tests:** Unit — `src/common/openapi/api-error-response.decorator.spec.ts`: o schema gerado para uma rota de teste contém o `$ref` de `ApiErrorEnvelope` e o `enum` com exatamente os códigos das classes passadas

**Dependencies:** none

**Acceptance criteria:**

- `ApiErrorResponse(409, [EmailAlreadyExistsException, ChannelHandleUnavailableException])` produz `enum: ['EMAIL_ALREADY_EXISTS', 'CHANNEL_HANDLE_UNAVAILABLE']`, sem nenhum desses códigos escrito como string no decorator ou no controller
- O corpo de erro devolvido pela API não muda (`test/error-format.e2e-spec.ts` continua passando)
- `cd nestjs-project && npx tsc --noEmit` e `npm run lint` terminam com exit code 0

---

### SI-6 — Códigos de erro tipados em todas as respostas de erro

**Description:** Troca a documentação das respostas de erro de auth e users — hoje só o `$ref` do envelope com os códigos em texto livre — pelo decorator do SI-5, para que cada status liste os códigos que de fato retorna. Appended by /plan-build append-mode on 2026-12-16 (openapi-spec-detail/TD-01; auth-backend/TD-28 Revision 2026-12-16).

**Technical actions:**

1. Em `src/auth/auth.controller.ts`, substituir cada `@ApiResponse({ status: 4xx, schema: { $ref: getSchemaPath(ApiErrorEnvelope) } })` por `ApiErrorResponse` com as classes de cada status: register 400 `VALIDATION_ERROR` / 409 `EMAIL_ALREADY_EXISTS`, `CHANNEL_HANDLE_UNAVAILABLE`; confirm-email e reset-password 400 `VALIDATION_ERROR`, `INVALID_OR_EXPIRED_TOKEN`; resend-confirmation e forgot-password 400 `VALIDATION_ERROR`; login 400 `VALIDATION_ERROR` / 401 `INVALID_CREDENTIALS` / 403 `EMAIL_NOT_CONFIRMED`; refresh 401 `INVALID_REFRESH_TOKEN`, `TOKEN_REUSE_DETECTED`; logout 401 `INVALID_ACCESS_TOKEN` (per `openapi-spec-detail/TD-01`)
2. Trocar o `@ApiResponse` 429 de nível de classe do `AuthController` por `ApiErrorResponse(429, [TOO_MANY_REQUESTS])` (per `openapi-spec-detail/TD-01`, `auth-backend/TD-28`)
3. Em `src/users/users.controller.ts`, documentar o 401 de `GET /users/me` como `INVALID_ACCESS_TOKEN` com o decorator
4. Rodar `npm run openapi:export` e commitar `nestjs-project/openapi.json` (per `auth-backend/TD-28`)

**Tests:** E2E — `test/openapi.e2e-spec.ts`: para cada endpoint da matriz `ENDPOINTS`, o `enum` de `error` de cada status de erro é exatamente o conjunto de códigos listado acima; a lista de status de cada endpoint não muda

**Dependencies:** SI-5 — usa o decorator

**Acceptance criteria:**

- Nenhum controller de `src/` documenta uma resposta 4xx com `$ref` simples de `ApiErrorEnvelope`; todas usam `ApiErrorResponse`
- Os status documentados por endpoint continuam os da matriz de `test/openapi.e2e-spec.ts`
- `cd nestjs-project && docker compose exec nestjs-api npm run test:e2e` passa, incluindo o teste que compara com o `openapi.json` commitado

---

### SI-7 — Cookie de refresh e headers no contrato

**Description:** Documenta o cookie `refresh_token` como credencial e os headers que o frontend precisa conhecer, para que o cliente gerado não exija um `params.cookie` que ele não consegue preencher. Appended by /plan-build append-mode on 2026-12-16 (openapi-spec-detail/TD-02; auth-backend/TD-28 Revision 2026-12-16).

**Technical actions:**

1. Em `src/common/openapi/openapi.ts`, registrar o scheme com `.addCookieAuth('refresh_token', { type: 'apiKey', in: 'cookie', name: 'refresh_token' }, 'refresh-cookie')`, usando o nome do cookie de `REFRESH_COOKIE_NAME` (per `openapi-spec-detail/TD-02`, `auth-backend/TD-11`; API em `docs/tasks/task-openapi-spec-detail/library-refs.md` § Cookie authentication)
2. Aplicar `@ApiCookieAuth('refresh-cookie')` em `POST /auth/refresh` e `POST /auth/logout`, sem declarar o cookie em `parameters` (per `openapi-spec-detail/TD-02`)
3. Documentar o header `Set-Cookie` (cookie `refresh_token`, `HttpOnly`, `SameSite=Strict`, `Path=/auth`) nas respostas 200 de login e refresh e na 204 de logout (que limpa o cookie), e o header `Retry-After` (segundos) na resposta 429, via a opção `headers` de `@ApiResponse` (per `auth-backend/TD-28` Revision 2026-12-16, `auth-backend/TD-11`)
4. Rodar `npm run openapi:export` e commitar `nestjs-project/openapi.json`

**Tests:** E2E — `test/openapi.e2e-spec.ts`: `components.securitySchemes['refresh-cookie']` é `{ type: 'apiKey', in: 'cookie', name: 'refresh_token' }`; refresh e logout exigem `refresh-cookie` e mais nenhuma operação o exige; `parameters` de refresh e logout não tem cookie; as respostas citadas têm os headers `Set-Cookie` e `Retry-After`. Ajustar o teste "requires the access token only on logout and /users/me" para o novo `security` de logout

**Dependencies:** SI-6 — o 429 que recebe `Retry-After` é o declarado no SI-6

**Acceptance criteria:**

- O `openapi.json` commitado declara o scheme `refresh-cookie` e o usa só em `/auth/refresh` e `/auth/logout`
- O bearer `access-token` continua exigido só em `/auth/logout` e `/users/me`
- `cd nestjs-project && docker compose exec nestjs-api npm run test:e2e`, `npx tsc --noEmit` e `npm run lint` passam

---

### SI-8 — Regerar o contrato do frontend com os erros tipados

**Description:** Leva a spec detalhada para o `next-frontend` e comprova que o `error` de cada chamada passa a ser a união dos códigos daquele endpoint. Appended by /plan-build append-mode on 2026-12-16 (openapi-docs-nestjs/TD-01, openapi-docs-nestjs/TD-02; openapi-spec-detail/TD-01, openapi-spec-detail/TD-02).

**Technical actions:**

1. Rodar `cd next-frontend && npm run api:generate` sobre o `openapi.json` dos SI-6 e SI-7 e commitar `lib/api/schema.d.ts` junto com ele (per `openapi-docs-nestjs/TD-02`)
2. Conferir que `lib/api/client.ts` continua compilando; manter o tipo `ApiErrorEnvelope` exportado (per `openapi-docs-nestjs/TD-01`)
3. Conferir que `/auth/refresh` e `/auth/logout` não exigem `params.cookie` no cliente gerado (per `openapi-spec-detail/TD-02`)

**Tests:** _(empty — generated types-only artifact; gated by the type-check ACs below)_

**Dependencies:** SI-6, SI-7 — o `openapi.json` precisa estar final

**Acceptance criteria:**

- Em `apiClient.POST("/auth/login", …)`, o tipo de `error.error` é `'VALIDATION_ERROR' | 'INVALID_CREDENTIALS' | 'EMAIL_NOT_CONFIRMED' | 'TOO_MANY_REQUESTS'`, e um `switch` sobre ele com um código fora dessa lista falha no type-check
- `apiClient.POST("/auth/refresh")` compila sem `params`
- `cd next-frontend && npm run api:check`, `npm run typecheck`, `npm run lint` e `npm run build` terminam com exit code 0

---

## Dependency Map

```
SI-1 (root)
└── SI-2 — depends on SI-1 (o CLI openapi-typescript gera schema.d.ts)
    ├── SI-3 — depends on SI-2 (api:check compara contra o schema.d.ts commitado)
    └── SI-4 — depends on SI-1 + SI-2 (cliente usa openapi-fetch e os paths gerados)

SI-5 (root — backend, appended 2026-12-16)
└── SI-6 — depends on SI-5 (aplica o decorator de erro)
    └── SI-7 — depends on SI-6 (Retry-After no 429 declarado no SI-6)
        └── SI-8 — depends on SI-6 + SI-7 + SI-2 (regera schema.d.ts sobre o openapi.json final)
```

---

## Deliverables

- [ ] SI-1 — Infra: instalar openapi-typescript e openapi-fetch
- [ ] SI-2 — Gerar os tipos do contrato a partir de openapi.json
- [ ] SI-3 — Checagem de sincronia do contrato no frontend
- [ ] SI-4 — Módulo do cliente tipado
- [ ] SI-5 — Decorator de resposta de erro com enum de códigos
- [ ] SI-6 — Códigos de erro tipados em todas as respostas de erro
- [ ] SI-7 — Cookie de refresh e headers no contrato
- [ ] SI-8 — Regerar o contrato do frontend com os erros tipados

**Full test suites:**

- [ ] Contrato do backend em sincronia (`cd nestjs-project && docker compose exec nestjs-api npm run test:e2e`)
- [ ] Suíte unitária do backend (`cd nestjs-project && docker compose exec nestjs-api npm test`)
- [ ] Type check e lint do backend (`cd nestjs-project && npx tsc --noEmit && npm run lint`)
- [ ] Contrato do frontend em sincronia (`cd next-frontend && npm run api:check`)
- [ ] Type/compilation checks pass (`cd next-frontend && npm run typecheck`)
- [ ] Lint passes (`cd next-frontend && npm run lint`)
- [ ] Project builds successfully (`cd next-frontend && npm run build`)

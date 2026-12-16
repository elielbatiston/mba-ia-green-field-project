---
scope_type: ad-hoc
related_phases: [2]
status: decided
date: 2026-12-16
scope_description: "Completar o nível de detalhe do openapi.json exportado pelo nestjs-project (auth-backend/TD-28, Revision 2026-12-16): códigos de erro tipados por resposta, cookie refresh_token nos endpoints de refresh e logout, headers Set-Cookie e Retry-After; regerar openapi.json mantendo o teste de drift e os tipos do next-frontend em sincronia. GET / (Hello World do scaffold) fora de escopo."
---

# Technical Decisions — OpenAPI Spec Detail (error codes and cookie contract)

_Subprojects in scope:_

- `nestjs-project/` — produces the spec: the `@nestjs/swagger` annotations, the shared error schema in `src/common/openapi/`, and the exported `openapi.json`. Both TDs below change what it emits.
- `next-frontend/` — consumes the spec through `openapi-typescript` 7.13 + `openapi-fetch` 0.17 (openapi-docs-nestjs/TD-01). Both TDs change its generated `lib/api/schema.d.ts` and, for TD-02, which arguments the typed client requires. No frontend-only decision is open.

Documenting the `Set-Cookie` header on login and refresh and the `Retry-After` header on 429 is not a TD. It is the `headers` option of `@ApiResponse`, and no option competes with it. Implementation resolves it.

---

## TD-01: Error Contract Typing — How Error Codes Appear in the OpenAPI Schema

**Scope:** Cross-layer

**Capability:** Transversal — covers: "Cadastro de usuário com e-mail e senha", "Confirmação de conta via e-mail com link de ativação", "Login e controle de sessão do usuário", "Logout", "Recuperação de senha: solicitação via e-mail → link com token → redefinição"

**Context:** auth-backend/TD-07 and TD-23 chose a `{ statusCode, error, message }` envelope whose `error` carries a machine-readable code "that the Next.js frontend can switch on". Today the spec types `error` as a plain `string`. The codes that each status can return appear only as free text in the response `description` (`'EMAIL_ALREADY_EXISTS or CHANNEL_HANDLE_UNAVAILABLE'`). The codes are spread across 8 `DomainException` subclasses (`readonly code`), `ValidationException` (`VALIDATION_ERROR`), the `HttpException` filter (`HttpStatus[status]`, e.g. `TOO_MANY_REQUESTS`) and the catch-all filter (`INTERNAL_ERROR`). Both sides are affected. The backend decides how to declare the codes, and openapi-fetch types each call's `error` as the union of that operation's 4XX/5XX response schemas, so the choice decides what the frontend can narrow on.

**Options:**

### Option A: Examples on the shared envelope
- Keep `error: string` on `ApiErrorEnvelope` and add per-status `examples` (one per code) to each `@ApiResponse`.
- **Pros:** Smallest change. Swagger UI shows every code. The generated types don't change.
- **Cons:** Documentation only. The frontend still gets `error: string`, so a typo in `case 'INVALID_CREDENTAILS'` compiles. The codes are still hand-typed text in the controllers, so they can drift from the exception classes.

### Option B: Per-response `error` enum, derived from the exception classes
- A small decorator in `src/common/openapi/` (e.g. `@ApiErrorResponse(status, [InvalidCredentialsException, ...])`) emits for each response a schema that combines `ApiErrorEnvelope` with `error: { enum: [...] }`. The enum values are read from each class's `code`, plus the framework codes (`VALIDATION_ERROR`, `TOO_MANY_REQUESTS`, `INVALID_ACCESS_TOKEN`) where they apply.
- **Pros:** The generated types narrow per endpoint and status: on login, `error.error` is `'VALIDATION_ERROR' | 'INVALID_CREDENTIALS' | 'EMAIL_NOT_CONFIRMED' | 'TOO_MANY_REQUESTS'`, so `switch` is checked exhaustively. The codes come from the exception classes, not from strings typed again in the controller.
- **Cons:** Adds one custom decorator to maintain. Listing which exceptions an endpoint can throw is still manual. If an exception is left out, it is simply missing from the union, and nothing catches that automatically. The generated `schema.d.ts` grows.

### Option C: One global `ErrorCode` enum on the envelope
- Declare every code once in a central list (an `ErrorCode` enum/const) and type `ApiErrorEnvelope.error` as that enum. The responses keep referencing the single shared schema.
- **Pros:** One place to register codes. The frontend gets a typed union instead of `string`, so typos fail to compile. The generated types change very little.
- **Cons:** The union is not narrowed: every endpoint appears to be able to return every code, so the frontend cannot tell which ones a given call really returns. A new exception still has to be added to the central list by hand. The list also couples every module to one shared file.

**Recommendation:** Option B. TD-07's goal is a code the frontend can switch on, and openapi-fetch already types each call's `error` as the union of that operation's error responses. Only a per-response enum turns that into a per-endpoint, exhaustively-checked switch in `next-frontend/`. Deriving the values from the exception classes' `code` removes the duplicated strings that A and C keep. The cost is one decorator in `src/common/openapi/`. The remaining risk, an exception left out of an endpoint's list, is the same one the current `description` text has today.

**Decision:** B — Per-response `error` enum, derived from the exception classes
**Libraries:** @nestjs/swagger

---

## TD-02: Refresh Cookie Contract — How `refresh_token` Is Modeled in the OpenAPI Schema

**Scope:** Cross-layer

**Capability:** Transversal — covers: "Login e controle de sessão do usuário", "Logout"

**Context:** `POST /auth/refresh` and `POST /auth/logout` read the `refresh_token` cookie (auth-backend/TD-11: `HttpOnly`, `SameSite=Strict`, `Path=/auth`), but the spec declares `parameters: []` for both. How the cookie is declared decides what `next-frontend` must pass. The installed `openapi-fetch` 0.17.0 requires `params` whenever an operation has a required parameter (`ParamsOption`: `RequiredKeysOf<T["parameters"]>`), but at runtime it only serializes `params.path`, `params.query` and `params.header`, never `params.cookie`. The browser sends the cookie on its own (with `credentials: 'include'`), and frontend code cannot read an `HttpOnly` cookie in any case.

**Options:**

### Option A: Cookie security scheme (`addCookieAuth` + `@ApiCookieAuth`)
- Register `addCookieAuth('refresh_token', …, 'refresh-cookie')` in the `DocumentBuilder` and put `@ApiCookieAuth('refresh-cookie')` on refresh and logout. The spec gets a `{ type: 'apiKey', in: 'cookie', name: 'refresh_token' }` scheme and a `security` requirement on both operations.
- **Pros:** Says what the cookie is: a credential the browser carries, like the existing `access-token` bearer scheme on `/users/me`. openapi-typescript doesn't put `security` into the operation types (the bearer scheme leaves no trace in `schema.d.ts` today), so the frontend call stays `client.POST('/auth/refresh')`. Swagger UI shows the requirement.
- **Cons:** Not visible in the generated types, so the frontend learns from the docs, not the compiler, that it needs `credentials: 'include'`.

### Option B: Optional `in: cookie` parameter
- Declare `refresh_token` as an optional cookie parameter on both operations (`@ApiParam`-style operation parameter with `in: 'cookie'`, `required: false`).
- **Pros:** Visible in `schema.d.ts` under `parameters.cookie`. The frontend call stays valid without `params`.
- **Cons:** "Optional" is wrong, because the endpoint returns 401 without it. The typed `params.cookie` field suggests the frontend can pass the token, but openapi-fetch ignores the field at runtime and the frontend never has the value.

### Option C: Required `in: cookie` parameter
- Declare `refresh_token` as a required cookie parameter on both operations.
- **Pros:** The most literal description of the request.
- **Cons:** Breaks the frontend contract. openapi-fetch would require `params: { cookie: { refresh_token: string } }` on every refresh and logout call, a value the frontend cannot read (`HttpOnly`) and that openapi-fetch would not send anyway. Callers would have to pass placeholder strings just to satisfy the compiler.

**Recommendation:** Option A. It documents the cookie as a credential, the same way the API already documents its bearer token. It is the only option that keeps the generated `openapi-fetch` calls honest: B and C type a `params.cookie` field the frontend can neither fill nor have sent. A needs `addCookieAuth`, one decorator on each of the two handlers, and nothing in `next-frontend/` beyond regenerating the types.

**Decision:** A — Cookie security scheme (`addCookieAuth` + `@ApiCookieAuth`)
**Libraries:** @nestjs/swagger

---

## Decisions Summary

| ID | Scope | Decision | Recommendation | Choice |
|----|-------|----------|---------------|--------|
| TD-01 | Cross-layer | Error Contract Typing — error codes in the OpenAPI schema | Option B (per-response enum from exception classes) | B |
| TD-02 | Cross-layer | Refresh Cookie Contract — `refresh_token` in the OpenAPI schema | Option A (cookie security scheme) | A |

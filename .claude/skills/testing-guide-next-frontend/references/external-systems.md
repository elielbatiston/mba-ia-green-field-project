> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# External Systems

`next-frontend` has one external system: the **NestJS API**. Object storage (video playback, thumbnails) will come later, through URLs the API returns.

| System | Strategy | Tool | Where |
|---|---|---|---|
| NestJS API (server-side calls via `apiClient` → `API_INTERNAL_URL`) | **Fake, always** | MSW `msw/node`, typed with `paths` | Vitest (node + jsdom) and the Next server under Playwright |
| BFF routes called by Client Components (`/api/...`) | Fake in component integration tests | MSW `server.use(...)` per test, typed with the Route Handler's response type | Vitest jsdom only — in Playwright the real Route Handlers run |
| Object storage (S3/MinIO media URLs) | Not called by tests | Static fixture URLs in handler responses; `next/image` with `unoptimized` is **not** a fix — add the host to `images.remotePatterns` | — |
| Real NestJS (`nestjs-api:3000`, `localhost:3000`) | **Never** | — | Must not appear in any test file or test config |

**Why always fake, even though the API runs in Docker:** the frontend's contract with the API is the generated `schema.d.ts`. A typed fake gives deterministic error codes (`429`, `EMAIL_NOT_CONFIRMED`) that a real backend can't produce on demand, and `api:check` + `typecheck` catch contract drift. The backend's own suite proves the API honors that schema.

## Files

```
mocks/
├── api-url.ts     # builds absolute API URLs from API_INTERNAL_URL
├── handlers.ts    # the default (happy-path) handler set — one per endpoint used
└── node.ts        # export const server = setupServer(...handlers)
```

```ts
// mocks/api-url.ts
import type { paths } from "@/lib/api/schema";

// OpenAPI path ("/videos/{id}") → MSW path ("http://api.test/videos/:id")
export function apiUrl(path: keyof paths): string {
  const base = process.env.API_INTERNAL_URL;
  if (!base) throw new Error("API_INTERNAL_URL is not set for tests");
  return new URL(path.replace(/\{(\w+)\}/g, ":$1"), base).toString();
}
```

```ts
// mocks/handlers.ts
import { http, HttpResponse } from "msw";
import type { components, paths } from "@/lib/api/schema";
import { apiUrl } from "./api-url";

type LoginBody = components["schemas"]["LoginDto"];
type LoginOk = paths["/auth/login"]["post"]["responses"][200]["content"]["application/json"];

export const handlers = [
  http.post<never, LoginBody, LoginOk>(apiUrl("/auth/login"), () =>
    HttpResponse.json(
      { accessToken: "test-access-token", tokenType: "Bearer", expiresIn: 900 },
      { headers: { "Set-Cookie": "refresh_token=test-refresh; HttpOnly; SameSite=Strict; Path=/auth" } },
    ),
  ),
];
```

Rules:
- **One default handler per endpoint the app uses**, returning the success response. Add it in the same change that starts calling the endpoint.
- **Type every body** with `paths`/`components`. After `npm run api:generate`, fix what `typecheck` flags here.
- **Errors are `ApiErrorEnvelope`s** whose `error` is a code the endpoint declares in the schema (`statusCode` matching the HTTP status).
- **Per-test scenarios** go in `server.use(...)` inside the test, not in `handlers.ts`. `afterEach` → `server.resetHandlers()` removes them.
- **Assert what the code under test sent** by capturing `request` inside the resolver (`await request.clone().json()`, `request.headers.get(...)`, `cookies` from the resolver info).

## Vitest lifecycle (`vitest.setup.msw.ts`)

```ts
import { afterAll, afterEach } from "vitest";
import { server } from "./mocks/node";

// Top level, not beforeAll: apiClient (openapi-fetch) captures globalThis.fetch when
// lib/api/client.ts is imported, which happens before beforeAll runs.
server.listen({ onUnhandledRequest: "error" });
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

> `next-frontend/CLAUDE.md` says `server.listen()` runs in `beforeAll`. Reason for the deviation: `openapi-fetch` 0.17 stores `fetch: baseFetch = globalThis.fetch` in `createClient`, and MSW intercepts by replacing `globalThis.fetch`. A client created before `listen()` keeps the original `fetch` and bypasses MSW (see `references/gotchas.md`). Confirm this with the first integration test when the tooling is installed, then update CLAUDE.md.

Set `API_INTERNAL_URL` to a fake host (`http://api.test`) in the Vitest config's `test.env`. Vitest doesn't load `.env` into `process.env`, and the fake host guarantees that nothing reaches the real API even if interception fails: a fake host can't resolve, so the test fails.

## Playwright (MSW inside the Next server)

```ts
// instrumentation.ts
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.MOCK_API === "1") {
    const { server } = await import("./mocks/node");
    server.listen({
      onUnhandledRequest(request, print) {
        // fail on any API call without a handler; let unrelated server fetches through
        if (request.url.startsWith(process.env.API_INTERNAL_URL!)) print.error();
      },
    });
  }
}
```

The flag name (`MOCK_API` here) is settled by the "Install the test tooling" task; add it to `.env.example` and the CLAUDE.md "Environment Variables" table. The Playwright `webServer.env` sets the flag and `API_INTERNAL_URL=http://api.test` (see `references/file-conventions.md`).

- `msw/node` in the Next server intercepts **server** requests only: Route Handlers, Server Components and Server Actions. That's why the BFF-only rule holds: the browser never calls the API directly.
- `server.use()` cannot be called from a Playwright test (different process). E2E error scenarios come from **input-keyed branches** in the default handlers, for example `email === "unconfirmed@example.test"` → `403 EMAIL_NOT_CONFIRMED`. Keep them few: only the critical error path of each flow. Every other error code is covered in Vitest.
- MSW state is per server process, so don't write handlers that keep mutable state between requests. Parallel Playwright workers share the same server.

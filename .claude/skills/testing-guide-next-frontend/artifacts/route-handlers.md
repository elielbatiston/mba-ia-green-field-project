> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# Route Handlers — BFF (`app/**/route.ts`)

Route Handlers are the frontend's backend-for-frontend: they receive the browser's request, call the NestJS API server-side through `apiClient` (`API_INTERNAL_URL`) and shape the response. They are the frontend's HTTP contract, the counterpart of NestJS controllers + services.

## What to test

- **Status code per outcome** — success, each `error` code the API endpoint can return (`VALIDATION_ERROR` → 400, `INVALID_CREDENTIALS` → 401, `EMAIL_NOT_CONFIRMED` → 403, …), and an unexpected API failure (500 / network error)
- **Response body** — the shape the browser consumes; an error body keeps the `ApiErrorEnvelope` code so the client can switch on it
- **Cookies** — `Set-Cookie` forwarded or set by the handler (name, `HttpOnly`, `SameSite`, `Path`); the refresh token never appears in the JSON body
- **Throttling** — a `429` from the API keeps its `Retry-After` header
- **Request forwarding** — the body/headers the handler sends to the API (assert via the MSW handler receiving them, not via a spy), e.g. `Authorization: Bearer …`, cookie forwarded to `/auth/refresh`
- **Input handling** — malformed JSON / missing fields, if the handler validates before calling the API
- **Dynamic params** — `ctx.params` (a Promise in Next 16) correctly used to build the API path

## Layer assignment

| Handler characteristics | Unit | Integration (`*.integration.test.ts`, node + MSW) | Playwright |
|---|---|---|---|
| Calls the API (every BFF handler) | ❌ | ✅ every status/error branch + cookies | ✅ only as part of a user flow |
| Has pure mapping logic (error code → status/message) | ✅ if extracted into a `lib/` function with branching | ✅ one test proving it's applied | — |
| Uses no API (e.g., health, static JSON) | ❌ | ✅ one test if it has branching; otherwise skip | — |

The integration test answers both the fundamentals' **integration** question (is the API contract right?) and the **HTTP contract** question (is the response right?) — there is no separate supertest-style layer.

## Setup pattern

```ts
// app/api/auth/login/__tests__/route.integration.test.ts
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/node";
import { apiUrl } from "@/mocks/api-url";
import type { paths } from "@/lib/api/schema";
import { POST } from "../route";

type LoginError =
  paths["/auth/login"]["post"]["responses"][401]["content"]["application/json"];

function loginRequest(body: unknown) {
  return new NextRequest("http://localhost:4000/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/login", () => {
  it("returns the access token and forwards the refresh cookie", async () => {
    const res = await POST(loginRequest({ email: "ana@example.test", password: "secret" }));

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ tokenType: "Bearer" });
    expect(res.headers.getSetCookie().join(";")).toMatch(/refresh_token=.*HttpOnly/i);
  });

  it("keeps the API error code on invalid credentials", async () => {
    server.use(
      http.post(apiUrl("/auth/login"), () =>
        HttpResponse.json<LoginError>(
          { statusCode: 401, error: "INVALID_CREDENTIALS", message: "Invalid credentials" },
          { status: 401 },
        ),
      ),
    );

    const res = await POST(loginRequest({ email: "ana@example.test", password: "wrong" }));

    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: "INVALID_CREDENTIALS" });
  });
});
```

Dynamic segment: `await GET(req, { params: Promise.resolve({ id: "42" }) })` — type the handler with `RouteContext<'/videos/[id]'>` (route groups are excluded from the literal).

Asserting what the handler sent to the API — capture it inside the MSW resolver, then assert on the captured value:

```ts
let sentAuth: string | null = null;
server.use(
  http.get(apiUrl("/users/me"), ({ request }) => {
    sentAuth = request.headers.get("authorization");
    return HttpResponse.json({ /* typed body */ });
  }),
);
await GET(new NextRequest("http://localhost:4000/api/me", { headers: { authorization: "Bearer t" } }));
expect(sentAuth).toBe("Bearer t");
```

**Testability rule for the implementation:** read cookies with `request.cookies.get(...)` and set them on the returned `NextResponse` (`res.cookies.set(...)`). `cookies()`/`headers()` from `next/headers` throw when the handler is called outside a Next request.

## When to skip

- Handlers that only `return Response.json(staticValue)` with no branching
- Re-testing in the handler test what a `lib/` mapping function already proves branch by branch — one test showing the mapping is applied is enough
- Testing `openapi-fetch` serialization or `NextResponse` itself

## Examples from project

None yet — the BFF does not exist. The first ones will be the `/auth/*` flows (`login`, `refresh`, `logout`, `register`, `forgot-password`, `reset-password`, `confirm-email`, `resend-confirmation`). Each needs one test per error code its API endpoint declares in `lib/api/schema.d.ts`, plus `429` + `Retry-After`. `refresh` and `logout` must prove the incoming `refresh_token` cookie is forwarded to the API.

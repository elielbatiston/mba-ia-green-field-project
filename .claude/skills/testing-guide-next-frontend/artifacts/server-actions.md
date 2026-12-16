> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# Server Actions (functions exported from `"use server"` modules)

Server Actions are the other half of the BFF: a Client Component form calls them (usually via `useActionState`), and they call the API through `apiClient` server-side. Suggested location: `app/**/actions.ts` or `lib/actions/*.ts`.

## What to test

- **Input branches** — `FormData` parsing and validation before the API call (missing/invalid fields return a state, not a throw)
- **API error handling** — each `error` code of the endpoint maps to the returned state (exhaustive `switch` on the `ApiErrorEnvelope.error` union); unexpected failures map to a generic error state
- **Success effects** — `redirect()` target, cookies set, `revalidatePath`/`updateTag` called when the action owns cache invalidation
- **Request sent to the API** — body and auth header (captured in the MSW resolver)
- **Throttling** — `429` → state carries the retry delay from `Retry-After`

## Layer assignment

| Action characteristics | Unit | Integration (`*.integration.test.ts`, node + MSW) | Playwright |
|---|---|---|---|
| Calls the API (typical) | ❌ | ✅ branches + API contract with the real `apiClient` | ✅ as part of the flow |
| Pure validation with no API call | ✅ if extracted to a `lib/` function | — | — |
| Progressive enhancement (form works without JS) | — | — | ✅ only if it's a requirement |

The component that calls the action is tested separately with the action module mocked (see `artifacts/feature-components.md`) — the action is owned code with its own tests.

## Setup pattern

```ts
// app/(auth)/login/__tests__/actions.integration.test.ts
import { describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/node";
import { apiUrl } from "@/mocks/api-url";
import { login } from "../actions";

// Request-scoped Next APIs have no request context in Vitest: replace them with in-memory fakes.
const cookieJar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name)! } : undefined),
    set: (name: string, value: string) => void cookieJar.set(name, value),
    delete: (name: string) => void cookieJar.delete(name),
  }),
}));

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

describe("login action", () => {
  it("returns the error code when the email is not confirmed", async () => {
    server.use(
      http.post(apiUrl("/auth/login"), () =>
        HttpResponse.json(
          { statusCode: 403, error: "EMAIL_NOT_CONFIRMED", message: "Confirm your email" },
          { status: 403 },
        ),
      ),
    );

    const state = await login(undefined, form({ email: "ana@example.test", password: "secret" }));

    expect(state).toMatchObject({ error: "EMAIL_NOT_CONFIRMED" });
  });

  it("redirects after a successful login", async () => {
    await expect(
      login(undefined, form({ email: "ana@example.test", password: "secret" })),
    ).rejects.toMatchObject({ digest: expect.stringMatching(/^NEXT_REDIRECT/) });
  });
});
```

`redirect()` works by **throwing** a special error (digest `NEXT_REDIRECT;…`). Assert it with `rejects`, as above. Mock `next/navigation`'s `redirect` only if you need the exact URL and the digest format gets in the way.

## When to skip

- Actions that only forward `FormData` to one API call with no branching **and** whose only error path is already covered by the same endpoint's Route Handler test — rare; most actions branch on error codes
- `revalidatePath`/`updateTag` mechanics (framework behavior) — only assert they're called when cache invalidation is the action's responsibility
- Testing the action again through the form component (the component test mocks it)

## Examples from project

None yet. `LoginForm` (`components/auth/login-form.tsx`) currently only calls `event.preventDefault()`. Its upcoming login action is the first case. It needs tests for `INVALID_CREDENTIALS`, `EMAIL_NOT_CONFIRMED`, `VALIDATION_ERROR`, `TOO_MANY_REQUESTS` (+ `Retry-After`) and the success redirect.

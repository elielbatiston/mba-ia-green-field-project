> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# `lib/` Utilities (`lib/**/*.ts`)

Non-React code: the typed API client (`lib/api/client.ts`) and its generated schema, the configured class merger (`lib/utils.ts` → `cn`), and future helpers — error-code → message mappers, session/data functions used by Server Components, formatters, validators.

## What to test

- **Branching logic** — exhaustive `switch` over an endpoint's `error` union (each code → message/status), validation rules, formatters with edge cases (durations `0`, `59`, `3600`; view counts `999` → `1K`)
- **Configured library contracts** — `cn`'s `classGroups`: a design-token class must win over its conflicting default (`rounded-4` vs `rounded-2`, `text-label-lg` must not drop `text-primary-foreground`, `shadow-card` vs `shadow-focus-ring`)
- **API-calling functions** (data loaders for Server Components, session helpers) — request sent, typed response mapping, each error code handled
- **Environment selection** — `apiClient` picks `API_INTERNAL_URL` on the server: proven implicitly by every node integration test (MSW only answers at that host)

## Layer assignment

| Function characteristics | Unit (`*.test.ts`) | Integration (`*.integration.test.ts`, node + MSW) |
|---|---|---|
| Pure with branching (mappers, formatters, validators) | ✅ | — |
| Configured library (`cn`) | ✅ real lib, no mocks | — |
| Calls the API through `apiClient` | ❌ | ✅ real `apiClient` + MSW |
| Branching **and** calls the API | ✅ extract the branching into a pure function | ✅ the API contract |
| Single-path, no branching (`apiClient` creation, re-exports) | ❌ | covered by other integration tests |
| `"server-only"` modules | (see `references/gotchas.md`) | ✅ |

## Setup pattern

Configured library — `cn`:

```ts
// lib/__tests__/utils.test.ts
import { describe, expect, it } from "vitest";
import { cn } from "../utils";

describe("cn design-token class groups", () => {
  it("keeps the text color when a text-style token is added", () => {
    expect(cn("text-primary-foreground", "text-label-lg")).toBe("text-primary-foreground text-label-lg");
  });

  it("lets a token radius override another radius", () => {
    expect(cn("rounded-2", "rounded-4")).toBe("rounded-4");
  });
});
```

Add one case whenever a token group is registered in `classGroups` (the design-system rule requires registering new text/radius/shadow tokens there).

API-calling function:

```ts
// lib/videos/__tests__/get-video.integration.test.ts
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/node";
import { apiUrl } from "@/mocks/api-url";
import { getVideo } from "../get-video";

it("returns null when the API answers 404", async () => {
  server.use(http.get(apiUrl("/videos/:id"), () =>
    HttpResponse.json({ statusCode: 404, error: "VIDEO_NOT_FOUND", message: "Not found" }, { status: 404 })));
  await expect(getVideo("42")).resolves.toBeNull();
});
```

## When to skip

- `lib/api/schema.d.ts` — generated; `npm run api:check` guards it
- `lib/api/client.ts` on its own — a single `createClient` call; its behavior is exercised by every integration test
- One-line helpers with no branching

## Examples from project

| Module | Classification | Tests |
|---|---|---|
| `lib/utils.ts` (`cn`) | Configured library (custom `classGroups`) | Unit: one case per registered group (font-size, rounded, shadow) |
| `lib/api/client.ts` | Single path; env-based base URL | None directly; covered by integration tests |
| `lib/api/schema.d.ts` | Generated types | None (`api:check`) |

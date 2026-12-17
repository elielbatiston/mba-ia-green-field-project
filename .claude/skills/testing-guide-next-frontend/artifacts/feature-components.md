> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# Feature Components (`components/<feature>/*.tsx`)

Feature components compose `ui/` primitives with feature copy and behavior (`components/auth/login-form.tsx`). Client Components (`"use client"`) hold state and events; the rest are synchronous Server Components that only arrange markup.

## What to test

- **User-visible behavior per state** — what appears after submit succeeds/fails, which message is shown for each API `error` code, pending state (button `loading` → `aria-busy`, inputs disabled)
- **Form semantics** — every input reachable by its label (`getByLabelText`), `required`/`type="email"` present on the inputs that need them, submission never puts credentials in the URL (POST / `preventDefault`)
- **Conditional rendering** — branches driven by props or state (empty vs populated lists, owner vs visitor actions)
- **Accessibility contract** — accessible names on buttons/links, error text associated with the field (`aria-invalid`, `aria-describedby`)

## Layer assignment

| Component characteristics | Unit (`*.test.tsx`, jsdom) | Integration (`*.integration.test.tsx`, jsdom + MSW) | Playwright |
|---|---|---|---|
| Presentational, no branching (`AuthFooter`, `BrandLogo`) | ❌ | ❌ | covered by the page flow |
| Props-driven branching | ✅ | — | — |
| State/events, calls a **Server Action** | ✅ mock the action module; assert the UI for each returned state | — | ✅ happy path in the flow |
| State/events, `fetch`es a **Route Handler** (`/api/...`) | — | ✅ MSW answers the BFF route; assert the UI | ✅ happy path in the flow |
| Uses `useRouter`/`usePathname`/`useSearchParams` | ✅ with `vi.mock("next/navigation")` | — | ✅ the real navigation |
| `async` Server Component | ❌ Vitest can't render it | — | ✅ (see `artifacts/pages.md`) |

Never `apiClient` directly from a Client Component (BFF-only rule) — so there is no "component + NestJS API" test.

## Setup pattern

Unit — form that calls a Server Action through `useActionState`:

```tsx
// components/auth/__tests__/login-form.test.tsx
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LoginForm } from "../login-form";
import { login } from "@/app/(auth)/login/actions";

vi.mock("@/app/(auth)/login/actions", () => ({ login: vi.fn() }));

describe("LoginForm", () => {
  it("shows the confirmation hint when the email is not confirmed", async () => {
    vi.mocked(login).mockResolvedValue({ error: "EMAIL_NOT_CONFIRMED" });
    const user = userEvent.setup();
    render(<LoginForm />);

    await user.type(screen.getByLabelText("Email address"), "ana@example.test");
    await user.type(screen.getByLabelText("Password"), "secret");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/confirm your email/i);
  });
});
```

The assertion is on what the user sees — never only `expect(login).toHaveBeenCalled()` (wiring test).

Integration — component that fetches a Route Handler:

```tsx
// components/videos/__tests__/like-button.integration.test.tsx
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/node";
// jsdom url is http://localhost:4000 (see references/file-conventions.md), so the BFF route is absolute here:
server.use(http.post("http://localhost:4000/api/videos/:id/like", () => HttpResponse.json({ liked: true, count: 11 })));
```

BFF routes are not part of `mocks/handlers.ts` (that file fakes the NestJS API at `API_INTERNAL_URL`). Declare them per test with `server.use(...)`. Their shape must match the real Route Handler's response type: export that type from the handler module and use it in the mock.

## When to skip

- Presentational components that only pass props to markup (`AuthFooter`, `BrandLogo`)
- Class names and layout (`flex`, `gap-6`, `max-w-112`) — design-system review, not tests
- Re-testing a `ui/` primitive's own behavior (e.g., spinner on `loading`) inside every feature component — assert the feature-level effect (`aria-busy` on the submit button) once

## Examples from project

| Component | Classification | Tests |
|---|---|---|
| `LoginForm` (`"use client"`) | Today: only `preventDefault` + static fields | None yet — label association is proven by the Playwright login flow; unit tests per returned state arrive with the login action |
| `AuthFooter` | Presentational, props → markup | None |
| `BrandLogo` | Presentational | None |

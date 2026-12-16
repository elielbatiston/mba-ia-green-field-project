> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# Pages (`app/**/page.tsx`)

Pages are Server Components by default and, per `next-frontend/CLAUDE.md`, only compose components — no styling decisions or business logic. In Next 16 `params`/`searchParams` are Promises (`PageProps<'/route'>`), so any page that reads them is `async`.

## What to test

- **Branching on route input** — a page that renders different components for `searchParams` (e.g. `?token=` present vs missing on reset-password) or calls `notFound()`/`redirect()`
- **The user flow the page belongs to** — reaching the page, filling it, the outcome (Playwright)
- **Static shell vs dynamic content** under Cache Components — what is visible immediately after navigation (Playwright `instant()` from `@next/playwright`, only if instant navigation is a requirement)

## Layer assignment

| Page characteristics | Unit (`*.test.tsx`, jsdom) | Integration | Playwright (`tests/*.spec.ts`) |
|---|---|---|---|
| Sync, only composes components (`LoginPage`) | ❌ | — | ✅ via the flow that visits it |
| Sync with branching on props | ✅ | — | ✅ flow |
| `async` (awaits `params`/`searchParams` or data) | ❌ not renderable in Vitest | ✅ the extracted `lib/` data function (node + MSW) | ✅ each branch that matters to the user |
| Calls `notFound()`/`redirect()` | ❌ | ✅ if the decision lives in a `lib/` function | ✅ the resulting page/URL |

**Design for testability:** keep the `async` page a thin shell — `await params` → call a `lib/` function → pass data to a sync component. The function gets an integration test, the component a unit test, and the shell one Playwright check.

## Setup pattern

Playwright flow (MSW runs inside the Next server, started by `instrumentation.ts` when the e2e flag is set — see `references/external-systems.md`):

```ts
// tests/login.spec.ts
import { expect, test } from "@playwright/test";

test("signs in and lands on the home page", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email address" }).fill("ana@example.test");
  await page.getByLabel("Password").filter({ visible: true }).fill("secret");
  await page.getByRole("button", { name: "Sign in" }).click();

  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
```

- Prefer `getByRole`, which ignores hidden elements. Cache Components keeps earlier routes in the DOM, hidden. Other locators (`getByLabel`, `locator()`) need `.filter({ visible: true })`.
- Error scenarios in e2e come from the shared handlers in `mocks/handlers.ts`, keyed on test inputs, because `server.use()` is not reachable from the Playwright process. Keep these to the critical error path. All the other error codes are covered by Vitest integration tests.

Unit test of a sync page with branching:

```tsx
import { render, screen } from "@testing-library/react";
import Page from "../page";
render(<Page />);
expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).toBeInTheDocument();
```

## When to skip

- Composition-only pages in Vitest — the Playwright flow covers them
- `metadata` objects (title strings) — framework behavior
- Repeating in Playwright every error code a Route Handler/Server Action test already proves

## Examples from project

| Page | Classification | Tests |
|---|---|---|
| `app/(auth)/login/page.tsx` | Sync, composition only | Playwright `tests/login.spec.ts` once login is wired; no Vitest test |
| `app/page.tsx` | `create-next-app` boilerplate (`docs/frontend-backlog.md`) | None — will be replaced |

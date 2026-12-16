> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# Future Types (App Router special files and other artifacts not yet in the project)

Guidance for artifacts `next-frontend` will likely add. When one of these grows into a regular pattern, move it to its own file in `artifacts/` and add it to the SKILL.md tables.

## `loading.tsx` (route-segment Suspense fallback)

- **What to test:** that the fallback appears during a slow navigation and is replaced by content — only when instant feedback is a product requirement.
- **Layer:** Playwright only, with `instant()` from `@next/playwright` (Cache Components). Do **not** delay requests with `page.route()` to see the fallback — it disables the browser cache and `next dev` skips Instant Navigation validation (bundled Playwright guide).
- **Skip:** static skeleton markup in Vitest.

## `error.tsx` / `global-error.tsx` (error boundaries, Client Components)

- **What to test:** the recovery UI — message shown and `reset()` called by the "Try again" button.
- **Layer:** Unit (jsdom): render the component with an `Error` and a `vi.fn()` `reset` (here the mock IS the observable contract — the prop Next passes). Playwright: one flow where the API fails (input-keyed MSW handler) and the boundary renders.
- **Skip:** testing that Next catches the error — framework behavior.

## `not-found.tsx` / `forbidden.tsx` / `unauthorized.tsx`

- **What to test:** the branch that triggers them (`notFound()` when the API answers 404) — in the `lib/` data function's integration test; the rendered page via Playwright (e.g., `/videos/does-not-exist` shows the not-found heading).
- **Skip:** the static page markup in Vitest.

## `instrumentation.ts`

- **Purpose here:** starts `msw/node` for e2e when the test flag is on (only when `NEXT_RUNTIME === "nodejs"`), later maybe observability.
- **What to test:** nothing directly. If the flag gate is wrong, every Playwright test fails, because `onUnhandledRequest: "error"` rejects any unmocked API call. That's the test. Make sure the gate can never be on in a production build: read a dedicated variable, not `NODE_ENV`.

## Metadata (`metadata` export, `generateMetadata`, `opengraph-image`)

- **What to test:** `generateMetadata` that branches (e.g., video title vs "Video not found") — extract the branching into a `lib/` function and unit/integration-test it; Playwright can assert `page.title()` in the relevant flow.
- **Skip:** static `metadata` objects.

## Context providers (`components/providers/*.tsx`)

- **What to test:** the state the provider exposes to consumers (render a small consumer in the test) — Unit (jsdom).
- **Skip:** providers that only pass a value through.

## `template.tsx`, `default.tsx`, parallel/intercepting routes (`@slot`, `(.)`)

- **What to test:** the navigation behavior they exist for (modal over the feed, state reset per navigation) — Playwright only; jsdom has no App Router runtime.

## `"use cache"` functions / cached data

- **What to test:** the data function's contract with the API (integration, node + MSW) — call it directly; caching semantics (`cacheLife`, `updateTag`) are framework behavior. If a mutation must invalidate a cache tag, assert that the Server Action calls the invalidation API (see `artifacts/server-actions.md`) and verify the fresh data in one Playwright flow.

---
name: testing-guide-next-frontend
description: >
  Testing guide for next-frontend. Reference this skill when planning features,
  implementing code, creating tests, or reviewing changes in next-frontend.
  Covers what to test, at which layer, and how to set up each test —
  organized by artifact type.
  Triggers on: planning next-frontend features, implementing next-frontend features,
  writing tests for next-frontend, reviewing next-frontend code, reviewing next-frontend tests,
  what should I test in next-frontend, how to test next-frontend, next-frontend test guide.
---

## 0. Purpose

This guide helps you decide **what to test**, at **which layer**, and **how to set up tests** for each type of artifact in `next-frontend`. When working on a specific artifact type, read the corresponding guide in `artifacts/` for the complete recipe. Supporting references (the fake API, mock rules, file conventions, gotchas) are in `references/`.

Artifact types covered: pages, layouts, `ui/` primitives, feature components, `lib/` utilities, Route Handlers (BFF), Server Actions, hooks and `proxy.ts`. Special files not yet in the project (`loading`, `error`, `not-found`, `instrumentation`, metadata) are in `artifacts/future-types.md`.

> **Status:** the test stack is decided in `next-frontend/CLAUDE.md` → "Testing" but not installed (`docs/frontend-backlog.md` → "Install the test tooling"). Do not write tests before that task is done. Use this guide to plan **testable** code from now on.

## 1. Testability Foundations

**Three tools, three questions.** Vitest + Testing Library in `jsdom` answers *is the component/function logic correct?* Vitest + MSW (`msw/node`) answers *is the contract with the NestJS API correct?* Playwright answers *does the user flow work in a real browser on the real Next runtime?* Each layer catches bugs the others cannot. Don't use a higher layer to prove something a lower one already proves.

**The only external system is the NestJS API, and it is always fake.** Every API call goes through `apiClient` (`openapi-fetch`, typed by `lib/api/schema.d.ts`). MSW answers at the network level, so the real `apiClient`, its base-URL selection and its serialization all run in tests. The MSW handlers are typed with `paths`, so after `npm run api:generate` a contract change breaks `typecheck` instead of leaving stale mocks behind. That is the frontend's equivalent of the backend's "real DB" rule. The fake is typed against the same schema the backend publishes.

**BFF-only rule (decided).** Client Components never call `apiClient` or the NestJS API. They call Server Actions or Route Handlers, and those call the API server-side through `API_INTERNAL_URL`. Two reasons:
- **The test environments only work this way.** `msw/node` in e2e intercepts server requests only, and in `jsdom` `apiClient` would pick `NEXT_PUBLIC_API_URL` (port 3000), which must never appear in tests.
- **It's cleaner.** The refresh-token cookie and throttling are handled in one place.

**Why Route Handlers are integration-tested as plain functions.** A Route Handler is `(Request) => Response`. Importing `POST` and calling it with a `NextRequest` exercises the real code, the real `apiClient` and MSW, without a Next server. These tests prove the BFF's HTTP contract: status, body, `Set-Cookie`, error-code mapping. In the backend guide, supertest E2E proves the same contract. **Design consequence:** read cookies from `request.cookies` and write them on the returned `NextResponse`. Avoid `cookies()`/`headers()` from `next/headers` in handlers: they throw outside a request scope, so a handler that uses them can't be called from a test.

**Why `async` Server Components go to Playwright.** React Testing Library's `render()` takes an element, not a Promise. Vitest cannot render `async` components (bundled docs: `node_modules/next/dist/docs/app/guides/testing/vitest.md`). Keep async components thin: move the data call into a `lib/` function (integration-tested with MSW) and the markup into a sync component (unit-tested). The async shell itself is covered by one Playwright flow.

**What jsdom does not give you.** jsdom runs no App Router runtime (`useRouter`, `useLinkStatus`, `onNavigate`, pending navigations), no CSS layout and no Cache Components preservation. Navigation and pending UI belong to Playwright. A Client Component that calls `useRouter()`/`usePathname()` needs `vi.mock("next/navigation")` in Vitest.

**Mock boundary in this stack.**
- **Mock owned code with its own tests:** a Server Action module when unit-testing the form that calls it.
- **Do not mock configured libraries.** Use the real `cn` with its `classGroups`, the real `cva` variants, the real `apiClient`, real Radix primitives.
- **Do not mock `fetch` or `apiClient`.** MSW is the only network fake. It keeps the request URL, method, body and headers under test.

**Version notes.**
- **Next.js 16.5:** `middleware.ts` is now `proxy.ts`, and the `params` of pages and handlers are Promises (`RouteContext<'/x/[id]'>`, `PageProps<'/x'>`).
- **Vitest 5:** `environmentMatchGlobs` is gone. The environment is chosen per entry in `test.projects`, and inline projects inherit the root config and merge arrays.
- **MSW 2:** `http`/`HttpResponse` replace `rest`/`res(ctx)`.
- **React 19.3 + RTL:** `@testing-library/dom` is a separate peer dependency.

## 2. Testing Criteria

### Worth testing

- **Route Handlers (BFF)** — status codes, response body, `Set-Cookie` forwarding, `ApiErrorEnvelope` code → response mapping, `429` + `Retry-After` propagation
- **Server Actions** — input validation branches, API error-code handling (exhaustive `switch` on `error`), `redirect()` on success
- **Error-code → user message mapping** — any exhaustive `switch` over an endpoint's `error` union
- **Feature components with state or events** — form submission and pending state, error message shown per error code, disabled/loading states (e.g., `LoginForm` once it calls the action)
- **`ui/` primitives with behavior** — `loading` → `aria-busy` + spinner, `asChild` rendering as the child element, `required` → asterisk, `aria-invalid` wiring (the behavior, not the classes)
- **Configured libraries** — `cn`'s `classGroups` (a design-token class must override its default, e.g. `rounded-4` vs `rounded-2`, `text-label-lg` keeping `text-primary-foreground`)
- **Accessibility contract** — every input has a label (`getByLabelText` works), decorative images have `alt=""`, buttons have accessible names
- **Security boundaries** — the refresh token never reaches client JS, auth redirects in `proxy.ts`, credentials never in the URL (form uses POST / prevents native GET submit)
- **Critical user flows (Playwright)** — sign in, sign up, confirm email, reset password, and later upload/publish

### NOT worth testing

- **Variant class strings** in `ui/` components (`bg-primary`, `h-10`, `rounded-4`) — mirror tests of the `cva` table; visual correctness is checked against Figma, not in tests
- **Presentational components with no branching** (`BrandLogo`, `AuthFooter`, `Card`) — they only arrange props into markup
- **Pages that only compose components** (`LoginPage`) — covered by the Playwright flow that visits them
- **Layouts and `metadata` objects** — framework behavior (fonts, `<html>` shell, title merging)
- **`next/link`, `next/image`, routing and file conventions** — trust Next
- **`openapi-fetch` serialization or MSW itself** — test YOUR handler/action against the fake API, not the libraries
- **Snapshots of component markup** — they break on every restyle and don't assert behavior
- **The same flow at two layers** — an error-code branch proven in a Route Handler integration test is not repeated in Playwright

## 3. Feature Implementation Checklist

For each artifact created or modified, check the required test layers:

| Artifact created | Required tests | Guide |
|---|---|---|
| Route Handler (`app/**/route.ts`) | Integration (node + MSW): status, body, cookies, each error code | `artifacts/route-handlers.md` |
| Server Action (`"use server"`) | Integration (node + MSW): branches + API contract | `artifacts/server-actions.md` |
| Feature component with state/events (`"use client"`) | Unit (jsdom): behavior per state; mock the Server Action module | `artifacts/feature-components.md` |
| Feature component that fetches a Route Handler | Integration (jsdom + MSW on the BFF route) | `artifacts/feature-components.md` |
| Presentational feature component | None | `artifacts/feature-components.md` |
| `ui/` primitive with behavior (`loading`, `asChild`, `required`) | Unit (jsdom): the behavior only | `artifacts/ui-components.md` |
| `ui/` primitive that only styles | None | `artifacts/ui-components.md` |
| `lib/` pure function with branching | Unit | `artifacts/lib-utilities.md` |
| `lib/` function that calls the API | Integration (node + MSW) | `artifacts/lib-utilities.md` |
| Configured lib (`cn` class groups) | Unit with the real lib | `artifacts/lib-utilities.md` |
| Hook (`use-*.ts`) with logic | Unit (`renderHook`) | `artifacts/hooks.md` |
| Sync page with branching | Unit | `artifacts/pages.md` |
| `async` page / Server Component | Playwright (+ integration of its `lib/` data function) | `artifacts/pages.md` |
| New user flow | Playwright: happy path + critical error path | `artifacts/pages.md` |
| `proxy.ts` | Unit (`next/experimental/testing/server`) + Playwright redirect | `artifacts/proxy.md` |
| New API endpoint used | Default handler in `mocks/handlers.ts`, typed with `paths` | `references/external-systems.md` |

**How to use:** after implementing a feature, walk through each row. For each artifact you created or modified, read the guide and verify the tests exist. Skip rows that don't apply.

## 4. Artifact Type Testing Guide

| Artifact Type | Pattern | Test Layer(s) | Guide |
|---|---|---|---|
| Pages | `app/**/page.tsx` | Unit (sync with branching) or Playwright (async/flows) | `artifacts/pages.md` |
| Layouts | `app/**/layout.tsx` | Usually none; Playwright via flows | `artifacts/layouts.md` |
| UI primitives | `components/ui/*.tsx` | Unit (behavior only) | `artifacts/ui-components.md` |
| Feature components | `components/<feature>/*.tsx` | Unit and/or Integration | `artifacts/feature-components.md` |
| `lib/` utilities | `lib/**/*.ts` | Unit (pure/configured) or Integration (API) | `artifacts/lib-utilities.md` |
| Route Handlers (BFF) | `app/**/route.ts` | Integration (node + MSW) | `artifacts/route-handlers.md` |
| Server Actions | functions in `"use server"` modules | Integration (node + MSW) | `artifacts/server-actions.md` |
| Hooks | `hooks/use-*.ts` | Unit (`renderHook`) | `artifacts/hooks.md` |
| Proxy | `proxy.ts` | Unit + Playwright | `artifacts/proxy.md` |
| Future types | `loading`/`error`/`not-found`/`instrumentation`/metadata | — | `artifacts/future-types.md` |

## 5. Anti-patterns — Do NOT Do This

- ❌ **Mock `fetch`, `apiClient` or `openapi-fetch`** — MSW is the only network fake; mocking the client hides URL, method, body and base-URL bugs (see `references/mock-health-rules.md`)
- ❌ **Call `apiClient` from a Client Component** — BFF-only rule; it also makes the code untestable (port 3000 in jsdom, not intercepted in e2e) (§1)
- ❌ **Let a test reach `nestjs-api` or port `3000`** — `onUnhandledRequest: "error"` must stay on; `API_INTERNAL_URL` is a fake host in tests (see `references/external-systems.md`)
- ❌ **Untyped or hand-shaped MSW responses** — handlers use `paths` types; an error body is an `ApiErrorEnvelope` with a code the endpoint can actually return (see `references/external-systems.md`)
- ❌ **Assert class strings or snapshot markup** — mirror tests of `cva`; assert roles, names, `aria-*`, `data-*` state attributes (see `artifacts/ui-components.md`)
- ❌ **Mock `cn`, `cva` or Radix primitives** — they are configured libraries; use them for real (§1)
- ❌ **Try to render an `async` Server Component in Vitest** — not supported; split data and markup, cover the shell in Playwright (see `artifacts/pages.md`)
- ❌ **Use `cookies()`/`headers()` from `next/headers` inside Route Handlers** — throws outside a request scope; use `request.cookies` / `NextResponse.cookies` (see `artifacts/route-handlers.md`)
- ❌ **Wiring-only assertions** (`expect(action).toHaveBeenCalled()` as the only check) — assert what the user sees after the action resolves (see `references/mock-health-rules.md`)
- ❌ **Name an MSW test `*.test.ts`** — any test that imports `msw` or calls a Route Handler is `*.integration.test.*` (see `references/file-conventions.md`)
- ❌ **Query by CSS selector or `getByTestId` first** — use `getByRole`/`getByLabelText`; in Playwright prefer `getByRole` (Cache Components keeps hidden routes in the DOM) (see `references/gotchas.md`)
- ❌ **Reuse a running dev server in Playwright** — it was not started with the MSW flag and talks to the real API (see `references/gotchas.md`)
- ❌ **Repeat in Playwright what Vitest proves** — e2e covers flows, navigation and async Server Components only (§2)

## 6. E2E Terminology Note

The universal fundamentals call **"E2E"** the layer that proves the *HTTP contract* (request → response). In `next-frontend` that layer is the **Route Handler integration test** (`*.integration.test.ts`, the handler called as a function with a `NextRequest`).

In this project, **"E2E" means Playwright** (`tests/*.spec.ts`): a real browser driving the built Next app, with MSW started inside the Next server via `instrumentation.ts`. It is browser-based, but it is **not** multi-service: the NestJS containers are never involved. When reading industry sources, map "API/HTTP integration tests" → Route Handler integration tests, and "E2E/browser tests" → Playwright.

## 7. References

| Topic | File |
|---|---|
| The fake NestJS API (MSW handlers, setup, e2e flag) | `references/external-systems.md` |
| Mock health rules & boundary principle | `references/mock-health-rules.md` |
| Suffixes, directories, Vitest projects, Playwright config | `references/file-conventions.md` |
| Next 16 / Vitest 5 / MSW / Playwright gotchas | `references/gotchas.md` |

## 8. How to Use This Guide

This guide is organized as a multi-file skill:
- **This file (SKILL.md)** — always loaded. Contains core rules, quick reference, and anti-patterns.
- **`artifacts/`** — one file per artifact type. Read the relevant file when creating or modifying that type.
- **`references/`** — supporting content. Read when you need details on the fake API, conventions, or gotchas.

When working on a feature:
1. Check §3 (Feature Implementation Checklist) to identify which artifacts need tests
2. Read the corresponding `artifacts/*.md` file for the complete testing recipe
3. Consult `references/` files as needed for the fake API, conventions, or pitfalls

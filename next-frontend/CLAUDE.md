# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

`next dev` also writes these blocks to a new `AGENTS.md`. This project keeps its agent instructions in `CLAUDE.md` only: delete a generated `AGENTS.md` and never commit it.

## Environment Startup Verification

**Default behavior:** starting the environment means starting the containers only — **never** start the Next.js dev server (or the NestJS one) unless the user explicitly asks to run/serve the application. The `next-frontend` and `nestjs-api` containers start idle (`tail -f /dev/null`).

After starting the stack, confirm it is up before proceeding (from the repository root):

```bash
docker compose ps                               # every service "running"
docker compose exec db pg_isready -U streamtube # "accepting connections"
curl http://localhost:8025/api/v1/info          # Mailpit: 200 + JSON
```

## Development Environment

The whole stack runs in Docker. The root `compose.yml` `include`s `nestjs-project/compose.yml` and `next-frontend/compose.yml`; all three declare the project name `streamtube`, so `docker compose` run at the root or in a subproject manages the same containers.

```bash
docker compose up -d                                  # from the repository root
docker compose exec next-frontend npm install         # first time only
docker compose exec next-frontend npm run dev         # only when asked; run in background
curl -I http://localhost:4000/login                   # expect 200 once the dev server is up
```

| Service | Host port | Notes |
|---|---|---|
| `next-frontend` | `4000` | This app. `next dev`/`next start` use `-p 4000` (3000 belongs to the API) |
| `nestjs-api` | `3000` | API; Swagger UI at `/docs` |
| `db` | `5432` | PostgreSQL, see `nestjs-project/CLAUDE.md` |
| `mailpit` | `8025` (UI), `1025` (SMTP) | Captures the auth emails, whose links point to `APP_FRONTEND_URL` (`http://localhost:4000`) |

First-time setup: `cp .env.example .env` here (and in `nestjs-project/`). The container bind-mounts this directory plus `../nestjs-project/openapi.json` (read-only), which `api:generate` reads.

## Commands

**Strict rule:** every `npm` and `npx` command runs **inside the container** (`docker compose exec next-frontend …`), never on the host — `node_modules` holds native binaries (SWC, Lightning CSS) installed for the container.

```bash
npm run dev              # Dev server on :4000 (Turbopack, hot reload) — long-running
npm run build            # Production build (output in .next/; dev output goes to .next/dev)
npm run start            # Serve the build on :4000 — long-running
npm run lint             # ESLint (eslint-config-next core-web-vitals + typescript)
npm run typecheck        # tsc --noEmit
npm run api:generate     # Regenerate lib/api/schema.d.ts from ../nestjs-project/openapi.json
npm run api:check        # Fail if schema.d.ts is out of sync with openapi.json
npx shadcn@latest add <name> --view   # Preview a primitive (see the design system rule)
```

The test stack is decided (see **Testing**) but **not installed yet**. Until it is, a change is done when `api:check`, `typecheck`, `lint` and `build` pass.

Long-running commands (`dev`, `start`, Vitest in watch mode) must run in background in the Bash tool. `vitest` without `run` watches by default: use `vitest run` for a one-off run.

## Testing

> **Status:** decided, not installed. No test dependency, config or script exists yet — see `docs/frontend-backlog.md` → "Install the test tooling". Do not write tests before that task is done.

### Test Type Selection

Choose the suffix by what the test really does, not by where the code under test lives. The suffix is a contract that drives the Vitest projects (environment, setup files) and the Playwright config.

| Suffix | Kind | Tool | Covers | Network | Location |
|---|---|---|---|---|---|
| `*.test.ts(x)` | **Unit** | Vitest (+ Testing Library for components) | Pure functions in `lib/`, synchronous components and pages, hooks | Forbidden | `__tests__/` next to the artifact |
| `*.integration.test.ts(x)` | **Integration** | Vitest + MSW (`msw/node`) | Route Handlers (the BFF) called as functions; components or pages that call the API | MSW fake API only | `__tests__/` next to the artifact |
| `*.spec.ts` | **End-to-end** | Playwright | User flows in a browser against the running app | MSW fake API, no NestJS | `next-frontend/tests/` |

- A test that imports `msw` or calls a Route Handler **must** be `*.integration.test.*`, never a plain `*.test.*`. Do not add new suffixes.
- **No test reaches the real NestJS API**: the `nestjs-api` host and port `3000` never appear in tests. The MSW server listens with `onUnhandledRequest: "error"`, so a request without a handler fails the test instead of leaking.
- **Environment:** Route Handler tests run in the `node` environment; component and page tests in `jsdom` (separate Vitest `test.projects`).
- Tests are covered by `npm run typecheck` (`tsconfig.json` includes every `.ts`/`.tsx`).

```
app/(auth)/login/__tests__/page.test.tsx
app/api/auth/login/route.ts
app/api/auth/login/__tests__/route.integration.test.ts
components/auth/__tests__/login-form.test.tsx
lib/__tests__/utils.test.ts
mocks/handlers.ts                     # the fake API (one handler set)
mocks/node.ts                         # setupServer(...handlers) from msw/node
tests/login.spec.ts                   # Playwright
```

### Route Handlers (BFF)

Integration tests import the exported method (`GET`, `POST`, …) from `app/**/route.ts`, call it with a `Request`/`NextRequest` built in the test and assert on the returned `Response` (status, body, headers such as `Set-Cookie`). They do not start a Next server. The handler's calls to the API go to `API_INTERNAL_URL` and are answered by MSW.

### Fake API (MSW)

- One handler set in `mocks/handlers.ts`, shared by Vitest and Playwright. Handlers target `API_INTERNAL_URL` and are typed with `paths` from `lib/api/schema.d.ts`, so a contract change (`api:generate`) shows up in `typecheck`.
- Error responses are an `ApiErrorEnvelope` with an `error` code the endpoint can actually return.
- Per-test scenarios (errors, `429` with `Retry-After`, empty lists) go in `server.use(...)` inside the test; the Vitest setup file runs `server.listen()` in `beforeAll`, `server.resetHandlers()` in `afterEach` and `server.close()` in `afterAll`.

### End-to-end (Playwright)

- The Next server under test starts with an environment flag that makes `instrumentation.ts` start `msw/node` with the same handlers (in `register()`, only when `NEXT_RUNTIME === "nodejs"`). The backend containers are not needed.
- `msw/node` intercepts only requests made by the server (Route Handlers, Server Components, Server Actions). Requests the browser sends straight to the API are **not** mocked, so in e2e flows the browser talks to the BFF.
- Cover with Playwright what Vitest cannot: `async` Server Components (not supported by Vitest) and the App Router navigation runtime (`useLinkStatus`, `onNavigate`, pending state).

### Test execution

During development run only the tests of the changed artifact. Before finishing, run the full suite (unit + integration + e2e) — see the root `CLAUDE.md` → "Definition of Done (Technical)".

## Environment Variables

| Variable | Read by | Value in Docker |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Browser | `http://localhost:3000` — inlined into the client bundle at `next build` |
| `API_INTERNAL_URL` | Server (Server Components, Route Handlers, Server Actions) | `http://nestjs-api:3000` — Compose service name, never `localhost` |

`lib/api/client.ts` picks one by `typeof window`. `.env*` is gitignored except `.env.example`, which lists every variable.

## Architecture

- **App Router** (`app/`) with route groups for layout sections (`app/(auth)/login`). Pages only compose components; they hold no styling decisions or business logic.
- **Components:** `components/ui/` holds generic primitives, one per Figma component; `components/<feature>/` (e.g. `auth/`) composes them with feature copy and behavior. `"use client"` only where state, events or browser APIs are needed — pages and layouts stay Server Components.
- **`lib/`:** `api/` is the typed API client and its generated schema; `utils.ts` exports `cn`, configured with the design-token class groups.
- **BFF:** Route Handlers (`app/**/route.ts`) are the frontend's backend-for-frontend layer; they call the API server-side through `apiClient`.
- **Tests** (see **Testing**): unit and integration tests in `__tests__/` next to the artifact they test; e2e tests in `tests/`; the MSW fake API in `mocks/`.
- **`next.config.ts`:** `cacheComponents` and `partialPrefetching` are on (rendering and caching follow the Cache Components model — read the bundled docs before using `fetch` caching, `use cache` or dynamic APIs); Tailwind CSS 4 runs as a Turbopack CSS loader, so there is no `tailwind.config` and no PostCSS config.
- **Typed routes:** `LayoutProps<"/">` / `PageProps<"/route">` are global helpers generated by Next; use them instead of hand-written prop types.
- **Design system:** `.claude/rules/nextjs-design-system.md` (Figma tokens, Tailwind utilities, `ui/` contract, icons) loads automatically for files in `app/`, `components/`, `lib/` and `public/`. Do not restate it here.
- **Known gaps:** `docs/frontend-backlog.md` lists deviations to fix as separate tasks (e.g. `app/page.tsx` is still boilerplate). Check it before copying an existing pattern.

## API contract

- Call the backend only through `apiClient` from `lib/api/client.ts`; do not use raw `fetch` against the API.
- Never edit `lib/api/schema.d.ts` by hand. It is generated from `../nestjs-project/openapi.json` with `npm run api:generate`.
- The MSW handlers in `mocks/` are typed against the same schema: after `api:generate`, fix the handlers `typecheck` flags so the fake API keeps matching the contract.
- Before finishing a change, run `npm run api:check` and `npm run typecheck` (along with `npm run lint`). If `api:check` fails, run `npm run api:generate` and commit the result.
- **Errors:** every error body is an `ApiErrorEnvelope` (`{ statusCode, error, message }`). `error` is typed per endpoint as the union of the codes that call can return (e.g. `INVALID_CREDENTIALS`); branch on it with an exhaustive `switch`, never on `message` or on untyped strings.
- **Auth:** the access token comes in the login/refresh response body and goes in `Authorization: Bearer …`. The refresh token is the `refresh_token` cookie (`HttpOnly`, `SameSite=Strict`, `Path=/auth`): the frontend never reads it, and calls to `/auth/refresh` and `/auth/logout` need `credentials: "include"` so the browser sends it.
- **Throttling:** `/auth/*` answers `429` with a `Retry-After` header.

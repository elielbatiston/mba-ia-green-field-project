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

There is **no test runner yet**. Until one exists, a change is done when `api:check`, `typecheck`, `lint` and `build` pass.

Long-running commands (`dev`, `start`) must run in background in the Bash tool.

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
- **`next.config.ts`:** `cacheComponents` and `partialPrefetching` are on (rendering and caching follow the Cache Components model — read the bundled docs before using `fetch` caching, `use cache` or dynamic APIs); Tailwind CSS 4 runs as a Turbopack CSS loader, so there is no `tailwind.config` and no PostCSS config.
- **Typed routes:** `LayoutProps<"/">` / `PageProps<"/route">` are global helpers generated by Next; use them instead of hand-written prop types.
- **Design system:** `.claude/rules/nextjs-design-system.md` (Figma tokens, Tailwind utilities, `ui/` contract, icons) loads automatically for files in `app/`, `components/`, `lib/` and `public/`. Do not restate it here.
- **Known gaps:** `docs/frontend-backlog.md` lists deviations to fix as separate tasks (e.g. `app/page.tsx` is still boilerplate). Check it before copying an existing pattern.

## API contract

- Call the backend only through `apiClient` from `lib/api/client.ts`; do not use raw `fetch` against the API.
- Never edit `lib/api/schema.d.ts` by hand. It is generated from `../nestjs-project/openapi.json` with `npm run api:generate`.
- Before finishing a change, run `npm run api:check` and `npm run typecheck` (along with `npm run lint`). If `api:check` fails, run `npm run api:generate` and commit the result.
- **Errors:** every error body is an `ApiErrorEnvelope` (`{ statusCode, error, message }`). `error` is typed per endpoint as the union of the codes that call can return (e.g. `INVALID_CREDENTIALS`); branch on it with an exhaustive `switch`, never on `message` or on untyped strings.
- **Auth:** the access token comes in the login/refresh response body and goes in `Authorization: Bearer …`. The refresh token is the `refresh_token` cookie (`HttpOnly`, `SameSite=Strict`, `Path=/auth`): the frontend never reads it, and calls to `/auth/refresh` and `/auth/logout` need `credentials: "include"` so the browser sends it.
- **Throttling:** `/auth/*` answers `429` with a `Retry-After` header.

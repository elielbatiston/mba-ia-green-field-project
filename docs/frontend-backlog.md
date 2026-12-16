# Frontend Backlog

Known gaps in `next-frontend/`: deviations from `.claude/rules/nextjs-design-system.md` and missing pieces of its environment. Each one is a separate task: do not fix it inside an unrelated change. Remove an item when it is done.

## Migrate `card`, `form-label` and `text-field` to `cn`

`components/ui/card.tsx`, `form-label.tsx` and `text-field.tsx` merge `className` with template strings, so a caller's class may not override the default (e.g. `rounded-2` plus a caller's `rounded-4`). Migrate them to `cn(...)` and add `data-slot`, following `components/ui/button.tsx`.

## Spinner as an icon component

The `Button` loading spinner is `public/icons/spinner.svg` rendered through `next/image`, with a hardcoded `fill="white"`. It is invisible on light surfaces (`outline`, `ghost`, `secondary`, `link`, and `default` in dark mode). Move it to `components/ui/icons/spinner-icon.tsx` with `currentColor`, use it in `button.tsx`, and delete `public/icons/`.

## Remove the Phosphor icon library

`@phosphor-icons/react` is still in `package.json` and `components.json` sets `iconLibrary: "phosphor"`, so `npx shadcn add` generates Phosphor imports. Remove the dependency and check which `iconLibrary` value the installed shadcn CLI accepts for a project without an icon library.

## Remove create-next-app boilerplate

`app/page.tsx`, the `metadata` in `app/layout.tsx` ("Create Next App") and `public/next.svg`, `vercel.svg`, `file.svg`, `globe.svg`, `window.svg` are still the `create-next-app` template. So is `README.md`, which still says the app runs on port 3000 (it runs on 4000).

## Enable CORS on the API for the frontend

`nestjs-project` never calls `enableCors`, so browser calls from `http://localhost:4000` to `http://localhost:3000` are blocked (server-side calls through `API_INTERNAL_URL` are not affected). Enable it in `configureApp` (`src/app.setup.ts`) with `origin` set to `APP_FRONTEND_URL` and `credentials: true`, which the `refresh_token` cookie on `/auth/refresh` and `/auth/logout` needs. Backend task.

## Update the root `CLAUDE.md` for the frontend

The root `CLAUDE.md` still lists `next-frontend/` as "not yet initialized" and does not mention the root `compose.yml` that brings up the whole stack.

## Install the test tooling

The test stack is decided and documented in `next-frontend/CLAUDE.md` → "Testing" (Vitest for unit and integration, MSW `msw/node` as the fake API, Playwright for e2e), but nothing is installed, so the Definition of Done is still limited to `api:check`, `typecheck`, `lint` and `build`. Install it as decided:

- Dev dependencies: `vitest`, `@vitejs/plugin-react`, `vite-tsconfig-paths`, `jsdom`, `@testing-library/react`, `@testing-library/dom`, `msw`, `@playwright/test`. The bundled Vitest guide asks for `@types/node@24` and Node.js 24.15+ for Vitest 5; the container runs `node:25.6.0-slim`, so check compatibility and bump `@types/node` (currently `^20`).
- `vitest.config.mts` with `test.projects`: `jsdom` for components and pages, `node` for Route Handlers, plus the MSW setup file.
- `mocks/handlers.ts` and `mocks/node.ts`, typed with `paths` from `lib/api/schema.d.ts`.
- `instrumentation.ts` that starts `msw/node` behind an environment flag; add the flag to `.env.example` and to the "Environment Variables" table.
- `playwright.config.ts` with `webServer` on port `4000` and the flag on; the Playwright browsers and their system dependencies in `Dockerfile.dev` (installing them needs root).
- `package.json` scripts; then list them in `next-frontend/CLAUDE.md` → "Commands", remove the "not installed" status and extend the Definition of Done.

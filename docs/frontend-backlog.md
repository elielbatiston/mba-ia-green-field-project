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

## Add a test runner

`next-frontend` has no test tooling, so its Definition of Done is limited to `api:check`, `typecheck`, `lint` and `build`. Choosing the runner (unit/component and end-to-end) is a technical decision to record in `docs/decisions/` first.

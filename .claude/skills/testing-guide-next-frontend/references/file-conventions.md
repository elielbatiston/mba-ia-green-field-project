> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# File Conventions

The source of truth is `next-frontend/CLAUDE.md` → "Testing". This file restates it and adds the expected config shape for the "Install the test tooling" task (`docs/frontend-backlog.md`).

## Suffixes — chosen by what the test does

| Suffix | Kind | Vitest project / tool | Environment | Network |
|---|---|---|---|---|
| `*.test.ts` / `*.test.tsx` | Unit | `unit` | jsdom | Forbidden |
| `*.integration.test.ts` | Integration (Route Handlers, Server Actions, `lib/` API functions, `proxy.ts` with API) | `integration-node` | node | MSW only |
| `*.integration.test.tsx` | Integration (components/hooks that fetch a Route Handler) | `integration-dom` | jsdom | MSW only |
| `*.spec.ts` | End-to-end | Playwright | Chromium | MSW inside the Next server |

- Any test that imports `msw` or calls a Route Handler is `*.integration.test.*`. Do not add new suffixes.
- In integration tests the file extension picks the environment: `.ts` → node, `.tsx` → jsdom. A Route Handler test is always `.ts`.
- Unit `.ts` tests (pure `lib/` functions, hooks via `renderHook`) also run in jsdom. That's harmless and keeps one unit project.

## Directories

```
app/api/auth/login/route.ts
app/api/auth/login/__tests__/route.integration.test.ts
app/(auth)/login/actions.ts
app/(auth)/login/__tests__/actions.integration.test.ts
components/ui/__tests__/button.test.tsx
components/auth/__tests__/login-form.test.tsx
hooks/__tests__/use-retry-countdown.test.ts
lib/__tests__/utils.test.ts
__tests__/proxy.test.ts
mocks/{api-url,handlers,node}.ts
mocks/empty.ts                            # stub for the "server-only" alias in Vitest
tests/login.spec.ts                       # Playwright
vitest.config.mts
vitest.setup.dom.ts
vitest.setup.msw.ts
playwright.config.ts
```

Unit and integration tests live in `__tests__/` next to the artifact. Playwright specs live in `tests/`. Test names describe behavior (`"shows the confirmation hint when the email is not confirmed"`), not implementation (`"calls login"`).

## Expected `vitest.config.mts` (Vitest 5)

```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

const jsdom = { jsdom: { url: "http://localhost:4000" } }; // never jsdom's default http://localhost:3000

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  resolve: { alias: { "server-only": new URL("./mocks/empty.ts", import.meta.url).pathname } },
  test: {
    env: { API_INTERNAL_URL: "http://api.test" },
    projects: [ // inline projects inherit the root config; arrays (setupFiles) are merged
      {
        test: {
          name: "unit",
          environment: "jsdom",
          environmentOptions: jsdom,
          include: ["**/__tests__/**/*.test.{ts,tsx}"],
          exclude: ["**/node_modules/**", "**/*.integration.test.*"],
          setupFiles: ["./vitest.setup.dom.ts"],
        },
      },
      {
        test: {
          name: "integration-node",
          environment: "node",
          include: ["**/__tests__/**/*.integration.test.ts"],
          exclude: ["**/node_modules/**"],
          setupFiles: ["./vitest.setup.msw.ts"],
        },
      },
      {
        test: {
          name: "integration-dom",
          environment: "jsdom",
          environmentOptions: jsdom,
          include: ["**/__tests__/**/*.integration.test.tsx"],
          exclude: ["**/node_modules/**"],
          setupFiles: ["./vitest.setup.dom.ts", "./vitest.setup.msw.ts"],
        },
      },
    ],
  },
});
```

`vitest.setup.dom.ts`:

```ts
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => cleanup()); // RTL auto-cleanup needs globals; we import from "vitest" explicitly
```

`vitest.setup.msw.ts`: see `references/external-systems.md`.

## Expected `playwright.config.ts`

```ts
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  use: { baseURL: "http://localhost:4000" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run build && npm run start", // test the production build (bundled Next docs)
    url: "http://localhost:4000/login",
    reuseExistingServer: false,                // a running dev server has no MSW flag
    env: { MOCK_API: "1", API_INTERNAL_URL: "http://api.test" },
    timeout: 180_000,
  },
});
```

## Dependencies and scripts

Decided list (backlog) plus the two added by this guide: `vitest`, `@vitejs/plugin-react`, `vite-tsconfig-paths`, `jsdom`, `@testing-library/react`, `@testing-library/dom`, **`@testing-library/user-event`**, **`@testing-library/jest-dom`**, `msw`, `@playwright/test` (+ `@next/playwright` only if `instant()` is needed). Bump `@types/node` as the backlog notes.

Expected scripts (run inside the container): `test` → `vitest run`, `test:watch` → `vitest`, `test:e2e` → `playwright test`. To run one project: `vitest run --project integration-node`.

## Coverage philosophy — pragmatic

No coverage percentage targets. Coverage comes from the §3 checklist in `../SKILL.md`. Every Route Handler and Server Action has one test per declared API error code. Every component with state has one test per visible state. Every user flow has one Playwright happy path plus its critical error path. Presentational components, layouts and composition-only pages get no Vitest tests.

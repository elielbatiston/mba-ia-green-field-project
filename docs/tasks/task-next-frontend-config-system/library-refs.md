---
libs:
  "zod":
    version: "^4.6.7"
    context7_id: "/colinhacks/zod"
    fetched_at: "2026-12-17T08:02:58-03:00"
  "server-only":
    version: "^0.0.1"
    context7_id: "/vercel/next.js"
    fetched_at: "2026-12-17T08:02:58-03:00"
  "@next/env":
    version: "16.5.1"
    context7_id: "/vercel/next.js"
    fetched_at: "2026-12-17T08:02:58-03:00"
sources_mtime:
  docs/decisions/technical-decisions-next-frontend-config-system.md: "2026-12-17 08:02:12.712810707 -0300"
---

# Library References

## zod

Decided by `next-frontend-config-system/TD-01` (schemas of `lib/env/server.ts` and `lib/env/client.ts`). Version 4.6.7 is already in `node_modules` as a transitive dependency (`eslint-config-next`, `shadcn`); it must become a direct dependency. Docs fetched for v4.6.7.

- **Schema + type:** `z.object({...})` with `type Env = z.infer<typeof schema>` — types come from the schema, no hand-written interface (unlike the backend's Joi `SchemaMap`).
- **URLs:** `z.url()` (Zod 4 top-level string format) for `API_INTERNAL_URL` / `NEXT_PUBLIC_API_URL`.
- **Boolean flags from env strings:** `z.stringbool()` (Zod 4.0+) — parses `"true" | "1" | "yes" | "on" | "y" | "enabled"` → `true` and `"false" | "0" | "no" | "off" | "n" | "disabled"` → `false`, case-insensitive; anything else fails with `invalid_value`. Use it for `API_MOCK` (TD-03). Do **not** use `z.coerce.boolean()` for env strings: it is `Boolean(input)`, so `"false"` becomes `true`.
- **Numbers:** `z.coerce.number()` (`Number(input)`) when a numeric variable appears.
- **Defaults / enums:** `.default(...)`, `z.enum([...])` (e.g. `NODE_ENV`).
- **Validation with one aggregated error:** `schema.safeParse(source)`; on failure, build the message from `error.issues` using `path` and `code` only — mirror the backend's `loadEnv()`, which reports keys and rule names and never values.

## server-only

Decided by `next-frontend-config-system/TD-01` (first import of `lib/env/server.ts`).

- `import "server-only"` at the top of a module makes Next fail the **build** when that module ends up in a client bundle.
- Next resolves it itself through compiler aliases: on server layers `server-only` → an empty module; on client layers → the throwing index. Next docs: the npm package contents are not used by Next; install it only so linting rules about extraneous dependencies do not flag it.
- Outside Next's bundler the package resolves by its `exports` map: `react-server` condition → `./empty.js`, `default` → `./index.js`, which **throws on import**. Consequences:
  - **Vitest:** any test that imports `lib/env/server.ts` (directly or through `apiClient` / a Route Handler) needs `server-only` aliased to an empty module (e.g. `resolve.alias` in `vitest.config.mts`, or `vi.mock("server-only", () => ({}))` in the setup file).
  - **`next.config.ts`:** do not import the server env module there (that is why TD-02 chose `instrumentation.ts`).

## @next/env

Decided by `next-frontend-config-system/TD-04` (load `.env.test` in Vitest and Playwright). Ships with `next` (installed 16.5.1); Next docs recommend installing it explicitly when importing it from config files. Context7 served current (canary) docs — no index for 16.5.1; the bundled `node_modules/next/dist/docs/app/guides/environment-variables.md` matches.

- **Signature:** `loadEnvConfig(dir, dev?, log = console, forceReload = false, onReload?) → { combinedEnv, parsedEnv, loadedEnvFiles }`. Results are cached per process; pass `forceReload = true` to reload.
- **Mode and files:** mode is `test` when `process.env.NODE_ENV === "test"`, else `development` if `dev`, else `production`. Files read in order (first value wins; existing `process.env` values are not overridden): `.env.{mode}.local`, `.env.local` (**skipped in `test` mode**), `.env.{mode}`, `.env`. Missing files are ignored silently.
- **Vitest:** Vitest sets `NODE_ENV=test`, so `loadEnvConfig(process.cwd())` in the config or setup file loads `.env.test` then `.env`.
- **Playwright:** `next dev` started by `webServer` runs as `development` and will not read `.env.test` by itself. `playwright.config.ts` must read the values (e.g. `loadEnvConfig` under `NODE_ENV=test`, or `parsedEnv`) and pass them explicitly in `webServer.env`.
- **ESM files** (`.mts` / `.mjs`, such as `vitest.config.mts`): `@next/env` is CommonJS — use `import nextEnv from "@next/env"; const { loadEnvConfig } = nextEnv;`. The named import throws `SyntaxError: Named export 'loadEnvConfig' not found`.

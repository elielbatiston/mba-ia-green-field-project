> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# Proxy (`proxy.ts`)

Next.js 16 renamed `middleware.ts` to `proxy.ts`. It runs before routing: redirects, rewrites, header/cookie manipulation. Not present yet. The likely first use is redirecting unauthenticated visitors away from protected routes (upload, studio) and signed-in users away from `/login`. The bundled docs call Proxy a last resort, so prefer checks in Server Components/Route Handlers when they're enough.

## What to test

- **Matcher scope** — which paths run the proxy and which don't (static assets, `/api/*`, public pages)
- **Decision branches** — redirect target for each condition (no cookie, cookie present), headers set on pass-through
- **Security boundary** — protected routes are never served to anonymous requests

## Layer assignment

| Proxy characteristics | Unit (`*.test.ts`, node) | Integration | Playwright |
|---|---|---|---|
| `config.matcher` | ✅ `unstable_doesMiddlewareMatch` | — | — |
| Redirect/rewrite branching | ✅ call `proxy(request)` + `getRedirectUrl`/`isRewrite` | — | ✅ one redirect per protected area |
| Calls the API (e.g., validate session) | ❌ | ✅ node + MSW | ✅ |

## Setup pattern

```ts
// __tests__/proxy.test.ts
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import {
  getRedirectUrl,
  unstable_doesMiddlewareMatch,
} from "next/experimental/testing/server";
import nextConfig from "../next.config";
import { config, proxy } from "../proxy";

describe("proxy", () => {
  it("does not run on static assets", () => {
    expect(unstable_doesMiddlewareMatch({ config, nextConfig, url: "/brand/streamtube-logo.svg" })).toBe(false);
  });

  it("redirects anonymous visitors from the studio to /login", async () => {
    const res = await proxy(new NextRequest("http://localhost:4000/studio"));
    expect(getRedirectUrl(res)).toBe("http://localhost:4000/login");
  });
});
```

These helpers live in `next/experimental/testing/server` (experimental, present in the installed `next`). Check the bundled docs (`node_modules/next/dist/docs/app/api-reference/file-conventions/proxy.md` → "Unit testing") before using them, as names may change between minor versions.

## When to skip

- Proxies that only add a static header — trust the framework
- Re-testing in Playwright every branch already unit-tested — keep one redirect per protected area

## Examples from project

None yet.

> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# Mock Health Rules

## Boundary rule for this stack

Mock across architecturally significant boundaries, never within one.

| Dependency | In unit tests | In integration tests | Why |
|---|---|---|---|
| NestJS API | never called (no network in unit tests) | **MSW** at the network level | Keeps the real `apiClient` URL/method/body/headers under test |
| `fetch`, `apiClient`, `openapi-fetch` | ❌ never mock | ❌ never mock | Mocking them hides base-URL, path and serialization bugs |
| Server Action module (owned, has its own integration tests) | ✅ `vi.mock` it in the component test | — | The component test proves the UI per returned state |
| Route Handler (owned) | — | ✅ MSW `server.use` on the BFF route in component integration tests | The handler has its own integration test |
| `cn`, `cva`, Radix primitives, `next/link`, `next/image` | ❌ use real | ❌ use real | Configured libraries / framework components work in jsdom |
| `next/navigation` (`useRouter`, `usePathname`, `useSearchParams`) | ✅ `vi.mock` — no App Router runtime in jsdom | ✅ same | Real navigation is proven in Playwright |
| `next/headers` (`cookies`, `headers`) in Server Actions | — | ✅ in-memory fake | No request scope in Vitest; Route Handlers use `request.cookies` instead and need no mock |
| `server-only` | ✅ stub as empty module (config alias) | ✅ same | The package throws outside the `react-server` condition |
| Timers (debounce, countdown) | ✅ `vi.useFakeTimers()` | — | Deterministic time |

## Litmus test

Can you state what the test proves **without mentioning a mock**? "Shows *Confirm your email* when sign-in returns `EMAIL_NOT_CONFIRMED`" passes. "Calls `login` with the form data" fails: it's a wiring test, so assert the visible outcome instead.

## Vitest mocking patterns

- `vi.mock("module", factory)` is hoisted above imports. Reference outer variables only through `vi.hoisted(() => ...)`.
- `vi.mocked(fn).mockResolvedValue(...)` for typed access to a mocked export. Keep the returned values typed with the real function's return type (`Awaited<ReturnType<typeof login>>`).
- `vi.spyOn(obj, "method")` only for globals you don't own and can't fake otherwise (e.g., `console.error` to silence an expected React error boundary log), and restore it in `afterEach` (`vi.restoreAllMocks()`).
- Never `vi.mock("@/lib/api/client")` — use MSW.

## Smells

- **More than two `vi.mock` calls in one component test** — the component does too much (split it) or the test belongs at a higher layer.
- **A test that mocks `next/navigation` to assert `router.push` was called** — fine only together with a visible outcome. For navigation itself, use Playwright.
- **An MSW handler that inspects the request and returns 500 on "unexpected" input** — asserting through the fake hides what was wrong. Capture the request and assert in the test.

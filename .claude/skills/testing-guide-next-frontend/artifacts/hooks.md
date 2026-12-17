> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# Hooks (`hooks/use-*.ts`)

Custom React hooks (`components.json` aliases `@/hooks`). None exist yet. Expected candidates: debounced search input, upload progress state, media player state, a countdown that respects `Retry-After`.

## What to test

- **State transitions** — initial state, each action/event, reset
- **Timing logic** — debounce, countdown, polling interval (with fake timers)
- **Cleanup** — listeners, timers and `AbortController`s are released on unmount
- **Edge inputs** — empty string, `0`, negative/NaN `Retry-After`

## Layer assignment

| Hook characteristics | Unit (`*.test.ts`, jsdom, `renderHook`) | Integration | Playwright |
|---|---|---|---|
| Local state / timing logic | ✅ | — | — |
| Wraps a Server Action (`useActionState` around an action) | ✅ mock the action module; assert the returned state sequence | — | — |
| Fetches a Route Handler | — | ✅ jsdom + MSW on the BFF route | — |
| Thin wrapper over a React/Next hook, no logic | ❌ | — | — |
| Depends on navigation (`useRouter`, `useLinkStatus`) | ✅ only your logic, with `vi.mock("next/navigation")` | — | ✅ the real navigation behavior |

## Setup pattern

```ts
// hooks/__tests__/use-retry-countdown.test.ts
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useRetryCountdown } from "../use-retry-countdown";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("counts down from Retry-After and then allows a retry", () => {
  const { result } = renderHook(() => useRetryCountdown(2));
  expect(result.current.canRetry).toBe(false);

  act(() => vi.advanceTimersByTime(2000));

  expect(result.current.canRetry).toBe(true);
});
```

`renderHook` and `act` come from `@testing-library/react` (React 19); do not install `@testing-library/react-hooks` (deprecated).

## When to skip

- Hooks that only re-export or rename another hook
- Testing React's own `useState`/`useEffect` semantics

## Examples from project

None yet.

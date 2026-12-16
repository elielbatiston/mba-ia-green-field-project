> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# Layouts (`app/**/layout.tsx`)

Layouts wrap route segments: the root layout sets `<html>`/`<body>`, fonts (`next/font/google`) and `metadata`. Route-group layouts (e.g. a future `app/(auth)/layout.tsx` or an authenticated shell) add shared chrome.

## What to test

- **Branching chrome** — a layout that renders different navigation for signed-in vs anonymous users, or redirects when there is no session
- **Shared UI that persists across navigation** — e.g. a sidebar that keeps its state when moving between child routes (Playwright)

## Layer assignment

| Layout characteristics | Unit | Integration | Playwright |
|---|---|---|---|
| Fonts, `<html>` shell, `metadata` (root layout) | ❌ framework behavior | — | — (implicitly exercised by every flow) |
| Static chrome (header, footer) | ❌ | — | ✅ only through flows |
| Session-dependent chrome / redirect (`async`) | ❌ not renderable in Vitest | ✅ the `lib/` session function (node + MSW) | ✅ signed-in vs anonymous |
| Client sub-component with state (menu toggle) | ✅ test that component, not the layout | — | — |

## Setup pattern

Move the logic out of the layout, then test it where it lands:

```tsx
// app/(app)/layout.tsx — thin shell
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const session = await getSession();          // lib/ — integration test with MSW
  return <AppShell user={session?.user}>{children}</AppShell>; // component — unit test
}
```

```ts
// tests/app-shell.spec.ts
test("anonymous visitors see the sign-in link", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
});
```

Don't import `app/layout.tsx` in Vitest. Next's compiler transforms `next/font/*` calls and Vitest doesn't, so the import fails or returns unusable objects.

## When to skip

- Root layout fonts, class names and `metadata`
- Layouts that only render `{children}` inside static markup

## Examples from project

| Layout | Classification | Tests |
|---|---|---|
| `app/layout.tsx` | Root shell: fonts, `metadata` (still "Create Next App", see `docs/frontend-backlog.md`) | None |

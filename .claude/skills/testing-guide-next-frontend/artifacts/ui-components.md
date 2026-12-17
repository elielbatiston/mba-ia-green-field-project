> Part of the `testing-guide-next-frontend` skill (see `../SKILL.md`).

# UI Primitives (`components/ui/*.tsx`)

One file per Figma component, built on shadcn/Radix with `cva` variants, merged with `cn`, exposing `data-slot` and variant `data-*` attributes (contract in `.claude/rules/nextjs-design-system.md` §2). Generic: no business logic, no data fetching.

## What to test

Only **behavior** the primitive adds on top of the native element:

- **State props** — `loading` sets `aria-busy="true"` and `data-loading="true"` and renders the decorative spinner; `required` renders the asterisk as `aria-hidden`
- **Polymorphism** — `asChild` renders the child element (e.g. `<a>`) with the button's `data-slot`/`data-variant` attributes and without a nested `<button>`
- **Prop forwarding that callers depend on** — `...props` reaches the native element (`disabled`, `type`, `aria-invalid`, `htmlFor`), and a caller's `className` overrides the default via `cn` (one test per primitive, using a token class that conflicts, e.g. `rounded-4` over `rounded-2`)
- **Accessibility contract** — the label is associated with its control (Radix `Label` + `htmlFor`), decorative images have `alt=""`

## Layer assignment

| Primitive characteristics | Unit (`*.test.tsx`, jsdom) | Integration | Playwright |
|---|---|---|---|
| State props / `asChild` / conditional children (`Button`, `FormLabel`) | ✅ behavior only | — | — |
| Pure styling wrapper (`Card`, `TextField` today) | ❌ | — | — |
| Radix primitive with interaction (Dialog, DropdownMenu, Tabs…) | ✅ your props/composition only (open state controlled from outside, accessible names) | — | ✅ if focus trap / keyboard flow is a requirement |

## Setup pattern

```tsx
// components/ui/__tests__/button.test.tsx
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Button } from "../button";

describe("Button", () => {
  it("marks itself busy while loading", () => {
    render(<Button loading>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveAttribute("data-loading", "true");
  });

  it("renders as its child with asChild", () => {
    render(<Button asChild><a href="/signup">Sign up</a></Button>);
    const link = screen.getByRole("link", { name: "Sign up" });
    expect(link).toHaveAttribute("data-slot", "button");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("lets a caller's token class override the default radius", () => {
    render(<Button size="md" className="rounded-2">Ok</Button>);
    expect(screen.getByRole("button")).toHaveClass("rounded-2");
    expect(screen.getByRole("button")).not.toHaveClass("rounded-4");
  });
});
```

The third test is the only acceptable class assertion: it proves the **`cn` class-group configuration**, not the variant table.

## When to skip

- Variant/size class strings (`bg-primary`, `h-10 px-6`) — mirror tests of `cva`; checked visually against Figma
- Hover/focus/disabled styles — CSS, not behavior
- Snapshots
- Radix internals (focus management, portal mounting) — trust the library

## Examples from project

| Primitive | Classification | Tests |
|---|---|---|
| `Button` | `loading`, `asChild`, `cn` override | Unit: the three tests above |
| `FormLabel` | `required` → asterisk (`aria-hidden`), label association | Unit: asterisk present only when `required` and hidden from the accessible name; `getByLabelText` finds the associated input |
| `TextField` | Styling wrapper of `<input>`; `aria-invalid` is a CSS variant | None (the `cn` override is proven once in `Button` and in `lib/utils`) |
| `Card` | Styling wrapper of `<div>` | None |

---
paths:
  - 'next-frontend/app/**'
  - 'next-frontend/components/**'
  - 'next-frontend/lib/**'
  - 'next-frontend/public/**'
  - 'next-frontend/components.json'
description: 'Design system rules for next-frontend: Figma tokens, Tailwind v4 utilities, shared components, assets and icons. Read before implementing any Figma design.'
---

# next-frontend Design System Rules

The Figma file **FC-Tube** (`fileKey: 02fSFvFOPB2bI5sJr5KAce`) is the source of truth; `next-frontend/app/globals.css` is its synchronized copy. Every visual value in a component comes from a token in that file — never from the raw value Figma MCP returns.

| Figma reference | Node |
|---|---|
| Token / variable collection (audit root) | `87:8725` |
| Button component (variants, sizes, states) | `101:126` |
| Login screen | `138:179` |

**Stack notes:** Tailwind CSS 4 is CSS-first — there is no `tailwind.config.js`; everything lives in `globals.css`. Variants use `cva`, primitives come from shadcn on `radix-ui`, and classes merge with `cn` (`createCn` in `lib/utils.ts`). Next.js 16 differs from training data: read `next-frontend/node_modules/next/dist/docs/` before using a Next API, and use context7 for Tailwind / shadcn / radix-ui.

## 1. Tokens (`app/globals.css`)

Three blocks: `:root` holds the semantic tokens for Figma mode **Light**; `@media (prefers-color-scheme: dark) { :root }` holds the same names for mode **Dark**; `@theme inline` exposes them as utilities (`--color-*`) and holds the theme-independent primitives, radius, text styles and shadows.

- **Hex only.** Never `oklch` — the shadcn CLI converts to it on `init`/`add`; revert it.
- **Dark mode is the media query**, not a `.dark` class. Do not add `.dark` or `@custom-variant dark`.
- **Both modes stay in sync:** a semantic variable declared in one `:root` must exist in the other.
- **Every semantic variable needs a `--color-*` alias** in `@theme inline`, otherwise no utility exists.
- **Never edit tokens by hand to match a design.** A value with no token starts in Figma, then: `/figma-audit-tokens <figma-url>` (writes `docs/figma-audit.json`; `items` must end empty) → `/figma-apply-tokens-tailwind-v4`.
- **New text, radius or shadow tokens must also be registered in `lib/utils.ts`** (`classGroups`). Otherwise `cn` reads `text-label-lg` as a color and drops `text-primary-foreground`, and `rounded-4` does not override `rounded-none`.

### Use semantic utilities

They switch theme on their own, so components need no `dark:` variants.

| Need | Use | Not |
|---|---|---|
| Surface | `bg-background`, `bg-card`, `bg-popover`, `bg-sidebar` | `bg-white`, `bg-neutral-100` |
| Text | `text-foreground`, `text-muted-foreground`, `text-card-foreground` | `text-black`, `text-almost-black-1000` |
| Actions | `bg-primary`/`bg-secondary`/`bg-muted`/`bg-accent` + matching `-foreground` | `bg-almost-black-1000`, `bg-neutral-200` |
| Links | `text-link` | `text-blue-700` |
| Status | fill: `bg-destructive`/`bg-success`/`bg-warning` (+ `-foreground`); text on a surface: `text-destructive-text`/`-success-text`/`-warning-text` | `bg-error-100`, `text-red-600` |
| Borders / inputs | `border-border`, `border-input`, `bg-input-background` | `border-neutral-300` |
| Focus / scrim | `ring-ring`, `shadow-focus-ring`, `bg-overlay` | `ring-blue-500`, `bg-black/50` |
| Other | `bg-progress-track`, `chart-1` … `chart-5` | |

Primitive ramps (`red-*`, `blue-*`, `almost-black-*`, `neutral-*`, `error-*`, `success-*`, `warning-*`, `*-alpha-*`) do not change with the theme; use one only when Figma binds the node to the primitive directly (e.g. the Button focus ring `ring-red-700/50`). **Never** use Tailwind's built-in palette (`zinc-*`, `gray-*`, `slate-*`…) or arbitrary values (`bg-[#383838]`, `text-[14px]`, `rounded-[10px]`) — `app/page.tsx` is boilerplate that does both; do not copy it.

### Typography, spacing, radius, shadows

- **Text:** each Figma `Inter/*` style is one utility setting size + line height + weight (`Inter/Heading/H1` → `text-h1`, `Inter/Body/MD` → `text-body-md`, `Inter/Label/2XL` → `text-label-2xl`). The full list is the `--text-*` tokens in `@theme inline`. Do not add `font-*`/`leading-*` unless the design overrides the style. Fonts: `font-sans`/`font-heading` = Inter, `font-mono` = Geist Mono.
- **Spacing** is 4px-based and matches Tailwind's multiplier: Figma px ÷ 4 (`gap-2` = 8px, `px-6` = 24px, `max-w-112` = 448px).
- **Radius** uses the numeric Figma scale (`rounded-1` 4px, `rounded-2` 8px, `rounded-3` 12px, `rounded-4` 16px, `rounded-full`…), never `rounded-sm/md/lg`.
- **Shadows** are the Figma effect styles: `shadow-card`, `shadow-drawer-left`, `shadow-button-focus`, `shadow-showcase-card`, `shadow-focus-ring`.

## 2. Components

- `components/ui/` — one file per Figma component, kebab-case after its name (`text-field.tsx` ↔ "Text Field"). Generic: no business logic, data fetching or feature copy.
- `components/<feature>/` (e.g. `auth/`) composes `ui/` primitives with feature text and behavior. Pages in `app/` only compose components.
- **Reuse before creating:** extend the matching `ui/` component with a variant instead of a lookalike. For a missing primitive use `npx shadcn@latest add`, restyle it to the tokens, and check the `globals.css` diff (oklch, `.dark`).
- **A shadcn primitive with a Figma counterpart must be brought in line with Figma before it is used.** shadcn's styles (`text-xs`, `rounded-none`, `h-8`, `ring-1`…) never match the design. Whenever one is installed or re-added:
  1. Preview first with `npx shadcn@latest add <name> --view`, and do not let it overwrite an existing `ui/` file.
  2. Name the file and export after the Figma component, not after shadcn (`input` → `text-field.tsx`/`TextField`, `label` → `form-label.tsx`/`FormLabel`).
  3. Fetch the Figma component set (`get_design_context` on the component node, not on an instance), then replace every class with tokens and map each Figma variant, state and property under the contract below.
  4. Remove the shadcn sub-components and classes the Figma component does not define, instead of inventing a style for them.
  5. Record the Figma node and the shadcn base in a comment (`// Figma: FC-Tube › TextField (node 82:5304)` / `` // Base: shadcn `input` ``), then render every state in both themes before the primitive is used.
- Named PascalCase exports in kebab-case files. `"use client"` only for state, events or browser APIs.
- Record the Figma node above the variants: `// Figma: FC-Tube › Button (node 101:126)`.

**Contract for `ui/` components — canonical example: `components/ui/button.tsx`.**

1. Figma variant properties → `cva` variants with the same names/values (lower-case). Figma states → CSS variants (`hover:`, `active:`, `focus-visible:`, `disabled:`, `data-[loading=true]:`), not props.
2. Props extend the native element (`React.ComponentProps<"button">`) and spread `...props`; `asChild` + `Slot.Root` (`radix-ui`) to render as a link.
3. Merge classes with `cn(...)` imported from `@/lib/utils` — shadcn generates `import { cn } from "cn"`, which skips the token `classGroups`; replace it.
4. Expose `data-slot` and the variant `data-*` attributes.
5. Accessibility: `aria-busy` when loading, `alt=""` on decorative images, every input tied to a `<label htmlFor>`.

## 3. Implementing a Figma design

1. Load the `figma:figma-design-to-code` skill, then `create_session` with the fileKey above (URL `node-id=101-126` → `nodeId 101:126`).
2. `get_design_context` + `get_screenshot`. The returned code is a **reference**: its arbitrary values (`bg-[#0f0f0f]`, `text-[24px]`) must be translated.
3. Translate by **Figma variable name**, not hex (`#0f0f0f` is `primary` on a button, `foreground` on text): color → semantic utility, text style → `text-*`, px → spacing/radius scale, effect → `shadow-*`. A variable with no token → stop and run the audit (§1).
4. Component instances → `components/ui/*`; icon instances → `components/ui/icons/*` (§5). Build the primitive first, then the feature component, then the page.
5. Check both themes (OS dark setting) and every interactive state, then `npx tsc --noEmit` and `npm run lint` in `next-frontend/`.

## 4. Assets and responsive

- Static images live in `public/brand/` (logo, multi-color art), referenced by root path and rendered with `next/image` + explicit `width`/`height`; decorative ones get `alt=""`.
- Download Figma assets (`download_assets`) into `public/` with kebab-case names; never hotlink Figma asset URLs (they expire). For Object Storage images (MinIO/S3), add the host to `images.remotePatterns` instead of using `unoptimized`.
- Mobile-first with Tailwind's default breakpoints. Constrain widths with `w-full` + a spacing-scale `max-w-*`, not fixed px. With several Figma frame widths, the smallest is the base.

## 5. Icons

All icons are **custom SVGs from Figma**, one React component per file in `components/ui/icons/`. No icon library (`@phosphor-icons/react`, `lucide-react`…), and no UI icon as an `.svg` file through `next/image`/`<img>` — it would not inherit `currentColor` nor the `Button` icon sizing. `npx shadcn add` still generates Phosphor imports (`iconLibrary: "phosphor"`): replace them with local icons.

- File `<figma-icon-name>-icon.tsx` → export `<Name>Icon` (`search-icon.tsx` → `SearchIcon`), named after the purpose in Figma, not the shape. Import from the file itself (no barrel). No `"use client"`.

```tsx
import type { ComponentProps } from "react";

// Figma: FC-Tube › Icons › Search (node <id>)
export function SearchIcon(props: ComponentProps<"svg">) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"   // keep the Figma viewBox
      width={24}            // Figma frame size, default only — no size-* class here
      height={24}
      fill="none"
      aria-hidden="true"    // decorative: an icon-only button gets aria-label instead
      focusable="false"
      {...props}            // last, so callers override className/size/aria-*
    >
      <path d="…" fill="currentColor" /> {/* always currentColor; color via text-* from outside */}
    </svg>
  );
}
```

- **Converting the Figma SVG:** remove `id`, `style`, `preserveAspectRatio`, `overflow` and empty `<g>`; replace every color in `fill`/`stroke` with `currentColor` (keep `fill="none"`); camelCase the attributes (`fillRule`, `clipRule`, `strokeWidth`, `strokeLinecap`, `strokeLinejoin`).
- **Sizing:** `size-4/5/6/8` from outside. Inside `Button`, an icon without `size-*` is sized automatically (`sm` 20px, `md` 24px, `lg` 32px).

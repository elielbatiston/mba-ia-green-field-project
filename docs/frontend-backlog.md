# Frontend Backlog

Gaps between `next-frontend/` and `.claude/rules/nextjs-design-system.md`. Each one is a separate task: do not fix it inside an unrelated change. Remove an item when it is done.

## Migrate `card`, `form-label` and `text-field` to `cn`

`components/ui/card.tsx`, `form-label.tsx` and `text-field.tsx` merge `className` with template strings, so a caller's class may not override the default (e.g. `rounded-2` plus a caller's `rounded-4`). Migrate them to `cn(...)` and add `data-slot`, following `components/ui/button.tsx`.

## Spinner as an icon component

The `Button` loading spinner is `public/icons/spinner.svg` rendered through `next/image`, with a hardcoded `fill="white"`. It is invisible on light surfaces (`outline`, `ghost`, `secondary`, `link`, and `default` in dark mode). Move it to `components/ui/icons/spinner-icon.tsx` with `currentColor`, use it in `button.tsx`, and delete `public/icons/`.

## Remove the Phosphor icon library

`@phosphor-icons/react` is still in `package.json` and `components.json` sets `iconLibrary: "phosphor"`, so `npx shadcn add` generates Phosphor imports. Remove the dependency and check which `iconLibrary` value the installed shadcn CLI accepts for a project without an icon library.

## Remove create-next-app boilerplate

`app/page.tsx`, the `metadata` in `app/layout.tsx` ("Create Next App") and `public/next.svg`, `vercel.svg`, `file.svg`, `globe.svg`, `window.svg` are still the `create-next-app` template.

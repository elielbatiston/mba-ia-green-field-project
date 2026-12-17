---
kind: task
name: task-next-frontend-config-system
status: clean
issue_count: 0
sources_mtime:
  docs/tasks/task-next-frontend-config-system/context.md: "2026-12-17 08:02:47.289058027 -0300"
  docs/decisions/technical-decisions-next-frontend-config-system.md: "2026-12-17 08:02:12.712810707 -0300"
issues:
  - id: OQ-1
    status: resolved
    summary: "TD-01 pending — single source of validated config and server/browser split"
    resolved_by: next-frontend-config-system/TD-01
  - id: OQ-2
    status: resolved
    summary: "TD-02 pending — when configuration is validated (fail-fast point)"
    resolved_by: next-frontend-config-system/TD-02
  - id: OQ-3
    status: resolved
    summary: "TD-03 pending — env var naming convention and canonical variable set"
    resolved_by: next-frontend-config-system/TD-03
  - id: OQ-4
    status: resolved
    summary: "TD-04 pending — .env files layout, test values and Compose integration"
    resolved_by: next-frontend-config-system/TD-04
  - id: OQ-5
    status: resolved
    summary: "TD-05 pending — consumer access pattern and enforcement"
    resolved_by: next-frontend-config-system/TD-05
---

# task-next-frontend-config-system — Validation

## Findings

### Inconsistencies

_None._

### Ambiguities

_None._

### Missing Decisions

_None._

### Inherited Constraint Conflicts

_None._

### Unresolved Open Questions

_None._

### UI Coverage Gaps

_None._ _(UI Inventory is logic-only — check skipped by construction.)_

## Resolved Issues

- **OQ-1** _(resolved_by next-frontend-config-system/TD-01)_ — TD-01 pending — single source of validated config and server/browser split. Decided: Option B (hand-written `zod` loaders, `server-only` on the server module).
- **OQ-2** _(resolved_by next-frontend-config-system/TD-02)_ — TD-02 pending — when configuration is validated. Decided: Option A (`instrumentation.ts` `register()`).
- **OQ-3** _(resolved_by next-frontend-config-system/TD-03)_ — TD-03 pending — env var naming convention and canonical variable set. Decided: Option A (prefix = namespace behind `NEXT_PUBLIC_`; `NEXT_PUBLIC_API_URL` kept until `next-frontend-typed-bff-contract`; MSW flag `API_MOCK`).
- **OQ-4** _(resolved_by next-frontend-config-system/TD-04)_ — TD-04 pending — `.env` files layout, test values and Compose integration. Decided: Option B (committed `.env.test` overlay via `@next/env`).
- **OQ-5** _(resolved_by next-frontend-config-system/TD-05)_ — TD-05 pending — consumer access pattern and enforcement. Decided: Option A (env modules + ESLint rule).

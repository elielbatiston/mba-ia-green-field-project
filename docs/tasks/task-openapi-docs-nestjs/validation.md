---
kind: task
name: task-openapi-docs-nestjs
status: clean
issue_count: 0
sources_mtime:
  docs/tasks/task-openapi-docs-nestjs/context.md: "2026-12-16 09:24:29.998743690 -0300"
  docs/decisions/technical-decisions-openapi-docs-nestjs.md: "2026-12-16 08:23:09.581673066 -0300"
issues:
  - id: AMB-1
    status: resolved
    summary: "Scope doesn't say if the task wires a first consumer or only generates the client"
    resolved_by: clarification
  - id: OQ-1
    status: resolved
    summary: "openapi-docs-nestjs/TD-01 pending — OpenAPI codegen strategy for the frontend"
    resolved_by: openapi-docs-nestjs/TD-01
  - id: OQ-2
    status: resolved
    summary: "openapi-docs-nestjs/TD-02 pending — keeping generated contract in sync with openapi.json"
    resolved_by: openapi-docs-nestjs/TD-02
  - id: AMB-2
    status: resolved
    summary: "Scope doesn't say if the OpenAPI spec-detail work is part of this task"
    resolved_by: clarification
advisories: []
---

# task-openapi-docs-nestjs — Validation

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

_None._ _(UI Inventory is logic-only — check not applicable.)_

## Resolved Issues

- **AMB-1** _(resolved_by clarification)_ — Scope doesn't say if the task wires a first consumer or only generates the client. Clarified 2026-12-16: the task delivers only the generated artifact, the configured client module and the sync check; no screen or call site uses the client in this task — the first consumer belongs to the task/phase that builds the screens.
- **OQ-1** _(resolved_by openapi-docs-nestjs/TD-01)_ — openapi-docs-nestjs/TD-01 pending — OpenAPI codegen strategy for the frontend. Decided: Option A (`openapi-typescript` + `openapi-fetch`).
- **OQ-2** _(resolved_by openapi-docs-nestjs/TD-02)_ — openapi-docs-nestjs/TD-02 pending — keeping generated contract in sync with openapi.json. Decided: Option A (committed generated file + `api:check` drift check).
- **AMB-2** _(resolved_by clarification)_ — Scope doesn't say if the OpenAPI spec-detail work is part of this task. Clarified 2026-12-16: the scope is widened — this task also covers detailing the spec in `nestjs-project` (per auth-backend/TD-28 Revision 2026-12-16, openapi-spec-detail/TD-01 and TD-02, plus the `Set-Cookie`/`Retry-After` headers) and regenerating `openapi.json` and `next-frontend/lib/api/schema.d.ts`; the work is appended as new SIs to the existing plan.

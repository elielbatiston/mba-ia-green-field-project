---
kind: task
name: task-openapi-spec-detail
status: dirty
issue_count: 0
sources_mtime:
  docs/tasks/task-openapi-spec-detail/context.md: "2026-12-16 09:14:02.645095743 -0300"
  docs/decisions/technical-decisions-openapi-spec-detail.md: "2026-12-16 09:11:24.155601495 -0300"
issues:
  - id: AMB-1
    status: resolved
    summary: "'Revisar respostas sem schema adequado (GET /)' has no defined target outcome"
    resolved_by: "scope edit — GET / declared out of scope"
  - id: MD-1
    status: resolved
    summary: "No TD decides how per-endpoint error codes are typed in the OpenAPI spec"
    resolved_by: openapi-spec-detail/TD-01
  - id: MD-2
    status: resolved
    summary: "No TD decides how the refresh_token cookie is modeled in the spec"
    resolved_by: openapi-spec-detail/TD-02
  - id: OQ-1
    status: resolved
    summary: "TD-01 pending — Error Contract Typing (error codes in the OpenAPI spec)"
    resolved_by: openapi-spec-detail/TD-01
  - id: OQ-2
    status: resolved
    summary: "TD-02 pending — Refresh Cookie Contract (refresh_token in the spec)"
    resolved_by: openapi-spec-detail/TD-02
advisories: []
---

# task-openapi-spec-detail — Validation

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

- **AMB-1** _(resolved_by scope edit — GET / declared out of scope)_ — 'Revisar respostas sem schema adequado (GET /)' has no defined target outcome.
- **MD-1** _(resolved_by openapi-spec-detail/TD-01)_ — No TD decides how per-endpoint error codes are typed in the OpenAPI spec.
- **MD-2** _(resolved_by openapi-spec-detail/TD-02)_ — No TD decides how the refresh_token cookie is modeled in the spec.
- **OQ-1** _(resolved_by openapi-spec-detail/TD-01)_ — TD-01 pending — Error Contract Typing. Decided: B (per-response `error` enum derived from the exception classes).
- **OQ-2** _(resolved_by openapi-spec-detail/TD-02)_ — TD-02 pending — Refresh Cookie Contract. Decided: A (cookie security scheme via `addCookieAuth` + `@ApiCookieAuth`).

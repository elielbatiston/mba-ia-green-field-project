---
subproject: backend
runner: jest+supertest
scope: phase-01-project-setup
si: SI-01.6
target_file: nestjs-project/test/health.e2e-spec.ts
---

# GET /health Test Plan

## Application Overview

`GET /health` is the API's liveness and readiness probe. It reports whether the process is up and whether the PostgreSQL connection answers a ping (Terminus `TypeOrmHealthIndicator.pingCheck('database')`). It is public, and its 503 body keeps the Terminus report instead of the global error shape.

## Test Scenarios

### 1. GET /health

**Setup:** `beforeAll` boots the full app with `createE2eApp()` (`test/utils/create-e2e-app.ts`) against the test database; `afterAll` closes it. No data is seeded.

#### 1.1. returns-200-with-database-up

**Covers AC:** #1, #3
**Source:** auto
**Last sync:** 2026-12-16T10:45:50Z

**Steps:**
  1. GET /health with no `Authorization` header while the database is reachable
    - expect: HTTP 200
    - expect: body `status` is `"ok"`
    - expect: body `info.database.status` is `"up"`

#### 1.2. returns-503-with-database-down

**Covers AC:** #2
**Source:** auto
**Last sync:** 2026-12-16T10:45:50Z

**Steps:**
  1. Destroy the app's TypeORM `DataSource` so the database ping fails
  2. GET /health
    - expect: HTTP 503
    - expect: body `status` is `"error"`
    - expect: body `error.database.status` is `"down"`

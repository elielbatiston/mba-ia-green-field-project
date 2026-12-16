---
subproject: backend
runner: jest+supertest
scope: phase-02-auth-backend
si: SI-02.11
target_file: nestjs-project/test/users.e2e-spec.ts
---

# GET /users/me Test Plan

## Application Overview

`GET /users/me` is the authenticated profile endpoint and the first route guarded by `JwtAuthGuard` outside auth. With a valid bearer access token it returns the caller's `User` representation (`{ id, email, emailConfirmedAt, createdAt, channel: { id, handle, name, description } }`, never `passwordHash`) with `Cache-Control: no-store`, since it is personal data. A missing, malformed, expired or non-access token, or a token whose user no longer exists, gives 401 `INVALID_ACCESS_TOKEN` with `WWW-Authenticate: Bearer` when no token was sent, or `Bearer error="invalid_token"` when a token was presented but failed.

## Test Scenarios

### 1. GET /users/me

**Setup:** `beforeAll` boots the full app with `createE2eApp()` (`test/utils/create-e2e-app.ts`) against the test database; `beforeEach` runs `cleanDatabase(app)` (`test/utils/db-cleanup.ts`), registers `ana@mail.com` / `12345678` via POST /auth/register (expect 201, keeps the returned `id` as `userId`) and confirms it with `confirmUser(app, email)` (`test/utils/confirm-user.ts`); `afterAll` closes the app. Tokens come from POST /auth/login (access token from the body, refresh token from the `refresh_token` cookie via `cookieOf`).

#### 1.1. returns-the-profile-with-the-channel-and-no-password-hash

**Covers AC:** #1
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/login with body `{ email: "ana@mail.com", password: "12345678" }`
    - expect: HTTP 200
  2. GET /users/me with header `Authorization: Bearer <accessToken>`
    - expect: HTTP 200
    - expect: body equals exactly `{ id: <userId>, email: "ana@mail.com", emailConfirmedAt: <string>, createdAt: <string>, channel: { id: <string>, handle: "ana", name: "ana", description: null } }` (no `passwordHash`)
    - expect: header `Cache-Control` is `no-store`

#### 1.2. returns-401-without-a-token

**Covers AC:** #2
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. GET /users/me with no `Authorization` header
    - expect: HTTP 401
    - expect: body matches `{ error: "INVALID_ACCESS_TOKEN" }`
    - expect: header `WWW-Authenticate` is `Bearer`

#### 1.3. returns-401-with-an-expired-token

**Covers AC:** #3
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. Sign `{ sub: <userId>, typ: "access" }` with the app's `JwtService` (from `JwtAuthModule`) and `expiresIn: -10`
  2. GET /users/me with header `Authorization: Bearer <expired token>`
    - expect: HTTP 401
    - expect: body matches `{ error: "INVALID_ACCESS_TOKEN" }`
    - expect: header `WWW-Authenticate` is `Bearer error="invalid_token"`

#### 1.4. returns-401-with-the-refresh-token-used-as-bearer

**Covers AC:** #3
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/login and take the JWT value of the `refresh_token` cookie
    - expect: HTTP 200
  2. GET /users/me with header `Authorization: Bearer <refresh JWT>`
    - expect: HTTP 401
    - expect: body matches `{ error: "INVALID_ACCESS_TOKEN" }`
    - expect: header `WWW-Authenticate` is `Bearer error="invalid_token"`

#### 1.5. returns-401-after-the-user-is-deleted

**Covers AC:** #4
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/login and keep the `accessToken`
    - expect: HTTP 200
  2. Delete the `users` row with id `<userId>` directly in the DB
  3. GET /users/me with header `Authorization: Bearer <accessToken>`
    - expect: HTTP 401
    - expect: body matches `{ error: "INVALID_ACCESS_TOKEN" }`
    - expect: header `WWW-Authenticate` is `Bearer error="invalid_token"`

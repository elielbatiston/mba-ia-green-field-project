---
subproject: backend
runner: jest+supertest
scope: phase-02-auth-backend
si: SI-02.10
target_file: nestjs-project/test/auth-session.e2e-spec.ts
---

# POST /auth/login, POST /auth/refresh, POST /auth/logout Test Plan

## Application Overview

These endpoints manage sessions. `POST /auth/login` checks email and password and, for a confirmed user, returns the `TokenResponse` (`{ accessToken, tokenType: "Bearer", expiresIn: 900 }`) with `Cache-Control: no-store` and sets the `refresh_token` cookie (`HttpOnly; SameSite=Strict; Path=/auth; Max-Age=604800`); an unknown email and a wrong password both give 401 `INVALID_CREDENTIALS` with `WWW-Authenticate: Bearer` so email existence is not revealed, and only correct credentials of an unconfirmed user give 403 `EMAIL_NOT_CONFIRMED`. `POST /auth/refresh` rotates the `refresh_token` cookie and returns a new access token, repeats the successor for a token reused within the 10-second grace window, and answers 401 `TOKEN_REUSE_DETECTED` (revoking the family) after it, or 401 `INVALID_REFRESH_TOKEN` for a missing, unknown or revoked cookie. `POST /auth/logout` requires a bearer access token (else 401 `INVALID_ACCESS_TOKEN`), revokes every refresh token of the user and clears the cookie with a 204.

## Test Scenarios

### 1. POST /auth/login

**Setup:** `beforeAll` boots the full app with `createE2eApp()` (`test/utils/create-e2e-app.ts`) against the test database; `beforeEach` runs `cleanDatabase(app)` (`test/utils/db-cleanup.ts`) and registers `ana@mail.com` / `12345678` via POST /auth/register (expect 201); the user stays unconfirmed unless the test calls `confirmUser(app, email)` (`test/utils/confirm-user.ts`); `afterAll` closes the app.

#### 1.1. returns-an-access-token-and-sets-the-refresh-cookie

**Covers AC:** #1
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. Confirm `ana@mail.com` directly in the DB (`confirmUser`)
  2. POST /auth/login with body `{ email: " Ana@Mail.com", password: "12345678" }`
    - expect: HTTP 200
    - expect: body equals `{ accessToken: <string>, tokenType: "Bearer", expiresIn: 900 }`
    - expect: header `Cache-Control` is `no-store`
    - expect: first `Set-Cookie` matches `^refresh_token=<jwt>;` (three dot-separated segments)
    - expect: `Set-Cookie` contains `Max-Age=604800;`, `Path=/auth;`, `HttpOnly` and `SameSite=Strict`
    - expect: `Set-Cookie` does not contain `Secure`

#### 1.2. answers-an-unknown-email-and-a-wrong-password-alike

**Covers AC:** #2
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. Confirm `ana@mail.com` directly in the DB (`confirmUser`)
  2. POST /auth/login with body `{ email: "nobody@mail.com", password: "12345678" }`
    - expect: HTTP 401
    - expect: body equals `{ statusCode: 401, error: "INVALID_CREDENTIALS", message: "Invalid email or password" }`
    - expect: header `WWW-Authenticate` is `Bearer`
    - expect: no `Set-Cookie` header
  3. POST /auth/login with body `{ email: "ana@mail.com", password: "wrong-one" }`
    - expect: HTTP 401
    - expect: body equals the unknown-email body
    - expect: header `WWW-Authenticate` is `Bearer`
    - expect: no `Set-Cookie` header

#### 1.3. returns-403-to-an-unconfirmed-user-only-with-the-right-password

**Covers AC:** #3, #4
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/login with body `{ email: "ana@mail.com", password: "12345678" }` for the unconfirmed user
    - expect: HTTP 403
    - expect: body matches `{ error: "EMAIL_NOT_CONFIRMED" }`
  2. POST /auth/login with body `{ email: "ana@mail.com", password: "wrong-one" }`
    - expect: HTTP 401
    - expect: body matches `{ error: "INVALID_CREDENTIALS" }`

#### 1.4. returns-400-validation-error-on-an-invalid-body

**Covers AC:** #1
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/login with body `{ email: "ana@mail.com", password: "" }`
    - expect: HTTP 400
    - expect: body matches `{ error: "VALIDATION_ERROR" }`

### 2. POST /auth/refresh

**Setup:** same app and outer `beforeEach` (`cleanDatabase(app)` + register `ana@mail.com`); a nested `beforeEach` confirms the user with `confirmUser(app, email)`. Cookies are read with `cookieOf` / `setCookie` (`test/utils/response-cookie.ts`) and sent back in the `Cookie` header.

#### 2.1. rotates-the-cookie-and-returns-a-new-access-token

**Covers AC:** #5
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/login with body `{ email: "ana@mail.com", password: "12345678" }`
    - expect: HTTP 200
  2. POST /auth/refresh with header `Cookie: <refresh_token from login>`
    - expect: HTTP 200
    - expect: body `accessToken` differs from the login `accessToken`
    - expect: header `Cache-Control` is `no-store`
    - expect: the `refresh_token` cookie differs from the login cookie
    - expect: `Set-Cookie` contains `Path=/auth;`

#### 2.2. repeats-the-successor-within-the-grace-window

**Covers AC:** #6
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/login and keep the cookie as `used`
    - expect: HTTP 200
  2. POST /auth/refresh with `Cookie: <used>` and keep the returned cookie as `successor`
    - expect: HTTP 200
  3. POST /auth/refresh with `Cookie: <used>` again, immediately
    - expect: HTTP 200
    - expect: the returned `refresh_token` cookie equals `successor`

#### 2.3. revokes-the-session-on-reuse-after-the-grace-window

**Covers AC:** #7
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/login and keep the cookie as `used`
    - expect: HTTP 200
  2. POST /auth/refresh with `Cookie: <used>` and keep the returned cookie as `successor`
    - expect: HTTP 200
  3. Backdate every `refresh_tokens.revoked_at` by 1 minute (`leaveGraceWindow`) to leave the grace window
  4. POST /auth/refresh with `Cookie: <used>`
    - expect: HTTP 401
    - expect: body matches `{ error: "TOKEN_REUSE_DETECTED" }`
    - expect: header `WWW-Authenticate` is `Bearer`
  5. POST /auth/refresh with `Cookie: <successor>`
    - expect: HTTP 401
    - expect: body matches `{ error: "INVALID_REFRESH_TOKEN" }`

#### 2.4. returns-401-without-the-cookie

**Covers AC:** #8
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/refresh with no `Cookie` header
    - expect: HTTP 401
    - expect: body matches `{ error: "INVALID_REFRESH_TOKEN" }`
    - expect: header `WWW-Authenticate` is `Bearer`

### 3. POST /auth/logout

**Setup:** same app and outer `beforeEach` (`cleanDatabase(app)` + register `ana@mail.com`); a nested `beforeEach` confirms the user with `confirmUser(app, email)`.

#### 3.1. returns-401-without-an-access-token

**Covers AC:** #10
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/logout with no `Authorization` header
    - expect: HTTP 401
    - expect: body matches `{ error: "INVALID_ACCESS_TOKEN" }`
    - expect: header `WWW-Authenticate` is `Bearer`

#### 3.2. ends-every-session-and-clears-the-cookie

**Covers AC:** #9
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/login and keep the cookie as `older`
    - expect: HTTP 200
  2. POST /auth/refresh with `Cookie: <older>` and keep the response as `rotated`
    - expect: HTTP 200
  3. POST /auth/login again (a second session) and keep the response as `other`
    - expect: HTTP 200
  4. POST /auth/logout with header `Authorization: Bearer <rotated accessToken>`
    - expect: HTTP 204
    - expect: response body is empty
    - expect: `Set-Cookie` is exactly `refresh_token=; Path=/auth; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Strict`
    - expect: DB has 0 `refresh_tokens` rows with `revokedAt` null
  5. POST /auth/refresh with the `rotated` cookie, then with the `other` cookie
    - expect: HTTP 401 for each
    - expect: body matches `{ error: "INVALID_REFRESH_TOKEN" }` for each
  6. POST /auth/refresh with `Cookie: <older>`
    - expect: HTTP 401

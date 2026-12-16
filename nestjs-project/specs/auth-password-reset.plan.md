---
subproject: backend
runner: jest+supertest
scope: phase-02-auth-backend
si: SI-02.12
target_file: nestjs-project/test/auth-password-reset.e2e-spec.ts
---

# POST /auth/forgot-password, POST /auth/reset-password Test Plan

## Application Overview

These anonymous endpoints implement password recovery. `POST /auth/forgot-password` issues a `password_reset` token (invalidating earlier ones) for a registered email, confirmed or not, and emails a `${APP_FRONTEND_URL}/reset-password?token=` link after commit; it always answers 204 with no body, identical for known and unknown emails. `POST /auth/reset-password` takes the 64-hex-character token and a new 8–128-character password and, in one transaction, consumes the token, replaces the password hash, confirms the email and revokes every refresh token of the user, answering 204; an unknown, used, expired or wrong-type token gives 400 `INVALID_OR_EXPIRED_TOKEN`. Both return 400 `VALIDATION_ERROR` when the body fails validation.

## Test Scenarios

### 1. POST /auth/forgot-password

**Setup:** `beforeAll` boots the full app with `createE2eApp()` (`test/utils/create-e2e-app.ts`) against the test database and the Mailpit SMTP server; `beforeEach` runs `cleanDatabase(app)` (`test/utils/db-cleanup.ts`), registers `ana@mail.com` / `12345678` via POST /auth/register (expect 201), waits for its confirmation email (`waitForMessageTo`) and then `clearMailbox()` (`test/utils/mailpit.ts`); `afterAll` closes the app. The user stays unconfirmed unless the test calls `confirmUser(app, email)` (`test/utils/confirm-user.ts`).

#### 1.1. returns-204-and-emails-a-reset-link-to-a-registered-address

**Covers AC:** #1
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/forgot-password with body `{ email: " Ana@Mail.com" }`
    - expect: HTTP 204
    - expect: response body is empty
    - expect: a Mailpit message addressed to `ana@mail.com` arrives whose HTML contains `${appConfig().frontendUrl}/reset-password?token=`

#### 1.2. returns-204-and-sends-nothing-for-an-unknown-email

**Covers AC:** #2
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/forgot-password with body `{ email: "nobody@mail.com" }`
    - expect: HTTP 204
    - expect: response body is empty
    - expect: no Mailpit message addressed to `nobody@mail.com` after the settle delay (`expectNoMessageTo`)

### 2. POST /auth/reset-password

**Setup:** same app and `beforeEach` (`cleanDatabase(app)` + register `ana@mail.com` + clear the mailbox). Reset tokens are obtained by POST /auth/forgot-password with `{ email: "ana@mail.com" }` (expect 204), reading the token from the reset email (`waitForMessageTo` + `extractToken`) and emptying the mailbox; resets send `{ token, password: "new-password" }`.

#### 2.1. replaces-the-password-and-rejects-the-reuse-of-the-token

**Covers AC:** #3, #6
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. Confirm `ana@mail.com` directly in the DB (`confirmUser`) and request a reset token
  2. POST /auth/reset-password with body `{ token: <emailed token>, password: "new-password" }`
    - expect: HTTP 204
    - expect: response body is empty
  3. POST /auth/login with body `{ email: "ana@mail.com", password: "new-password" }`
    - expect: HTTP 200
  4. POST /auth/login with body `{ email: "ana@mail.com", password: "12345678" }`
    - expect: HTTP 401
    - expect: body matches `{ error: "INVALID_CREDENTIALS" }`
  5. POST /auth/reset-password with the same token again
    - expect: HTTP 400
    - expect: body matches `{ error: "INVALID_OR_EXPIRED_TOKEN" }`

#### 2.2. confirms-an-unconfirmed-account

**Covers AC:** #5
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. Request a reset token for the unconfirmed `ana@mail.com`
  2. POST /auth/reset-password with body `{ token: <emailed token>, password: "new-password" }`
    - expect: HTTP 204
    - expect: DB user `ana@mail.com` has `emailConfirmedAt` set (a `Date`)
  3. POST /auth/login with body `{ email: "ana@mail.com", password: "new-password" }`
    - expect: HTTP 200

#### 2.3. ends-every-earlier-session

**Covers AC:** #4
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. Confirm `ana@mail.com` directly in the DB (`confirmUser`)
  2. POST /auth/login with the old password and keep the cookie as `first`
    - expect: HTTP 200
  3. POST /auth/refresh with `Cookie: <first>` and keep the returned cookie as `rotated`
    - expect: HTTP 200
  4. POST /auth/login again and keep the cookie as `other`
    - expect: HTTP 200
  5. Request a reset token and POST /auth/reset-password with body `{ token: <emailed token>, password: "new-password" }`
    - expect: HTTP 204
  6. POST /auth/refresh with `Cookie: <rotated>`, then with `Cookie: <other>`
    - expect: HTTP 401 for each
    - expect: body matches `{ error: "INVALID_REFRESH_TOKEN" }` for each
  7. POST /auth/refresh with `Cookie: <first>`
    - expect: HTTP 401 (status only)

#### 2.4. invalidates-the-first-link-when-a-second-one-is-requested

**Covers AC:** #7
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. Request a reset token and keep it as `previous`
  2. Request a second reset token
  3. POST /auth/reset-password with body `{ token: <previous>, password: "new-password" }`
    - expect: HTTP 400
    - expect: body matches `{ error: "INVALID_OR_EXPIRED_TOKEN" }`
  4. POST /auth/reset-password with body `{ token: <second token>, password: "new-password" }`
    - expect: HTTP 204

#### 2.5. rejects-an-expired-token

**Covers AC:** #6
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. Request a reset token
  2. Backdate every `user_action_tokens.expires_at` to the past (`expireActionTokens`)
  3. POST /auth/reset-password with body `{ token: <emailed token>, password: "new-password" }`
    - expect: HTTP 400
    - expect: body matches `{ error: "INVALID_OR_EXPIRED_TOKEN" }`

### 3. POST /auth/forgot-password, POST /auth/reset-password — request validation

**Setup:** same app and `beforeEach` (`cleanDatabase(app)` + register `ana@mail.com` + clear the mailbox). Implemented as a single `it.each` over the two rows below.

#### 3.1. returns-400-validation-error-on-path

**Covers AC:** #6
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/forgot-password with body `{ email: "not-an-email" }`
    - expect: HTTP 400
    - expect: body matches `{ error: "VALIDATION_ERROR" }`
  2. POST /auth/reset-password with body `{ token: "aaaa…a" (64 × "a"), password: "short" }`
    - expect: HTTP 400
    - expect: body matches `{ error: "VALIDATION_ERROR" }`

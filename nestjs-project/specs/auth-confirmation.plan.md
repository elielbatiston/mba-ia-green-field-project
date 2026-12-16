---
subproject: backend
runner: jest+supertest
scope: phase-02-auth-backend
si: SI-02.9
target_file: nestjs-project/test/auth-confirmation.e2e-spec.ts
---

# POST /auth/confirm-email, POST /auth/resend-confirmation Test Plan

## Application Overview

`POST /auth/confirm-email` confirms an account from the 64-hex-character token emailed at registration: in one transaction it consumes the `email_confirmation` token and sets the user's `emailConfirmedAt`, answering 204 with no body, or 400 `INVALID_OR_EXPIRED_TOKEN` for an unknown, used, expired or wrong-type token. `POST /auth/resend-confirmation` issues a fresh confirmation token (invalidating earlier ones) and emails it when the address belongs to an unconfirmed user; for unknown or already-confirmed emails it does nothing, and it always answers 204 with no body so account existence is never revealed. Both endpoints are anonymous and return 400 `VALIDATION_ERROR` when the body fails validation.

## Test Scenarios

### 1. POST /auth/confirm-email

**Setup:** `beforeAll` boots the full app with `createE2eApp()` (`test/utils/create-e2e-app.ts`) against the test database and the Mailpit SMTP server; `beforeEach` runs `cleanDatabase(app)` (`test/utils/db-cleanup.ts`) and `clearMailbox()` (`test/utils/mailpit.ts`); `afterAll` closes the app. Where needed, the test registers `ana@mail.com` via POST /auth/register, reads the token from the confirmation email (`waitForMessageTo` + `extractToken`) and empties the mailbox.

#### 1.1. confirms-with-the-emailed-token-and-rejects-its-reuse

**Covers AC:** #1, #2
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/register with body `{ email: "ana@mail.com", password: "12345678" }` and take the token from the confirmation email
    - expect: HTTP 201
  2. POST /auth/confirm-email with body `{ token: <emailed token> }`
    - expect: HTTP 204
    - expect: response body is empty
    - expect: DB user `ana@mail.com` has `emailConfirmedAt` set (a `Date`)
  3. POST /auth/confirm-email with the same body again
    - expect: HTTP 400
    - expect: body equals `{ statusCode: 400, error: "INVALID_OR_EXPIRED_TOKEN", message: "Token is invalid or has expired" }`

### 2. POST /auth/resend-confirmation

**Setup:** same app, `cleanDatabase(app)` + `clearMailbox()` in `beforeEach`; the user `ana@mail.com` is registered through POST /auth/register inside the test when needed.

#### 2.1. resends-to-an-unconfirmed-user-and-invalidates-the-previous-token

**Covers AC:** #4
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/register with body `{ email: "ana@mail.com", password: "12345678" }` and keep the emailed token as `previous`
    - expect: HTTP 201
  2. POST /auth/resend-confirmation with body `{ email: " Ana@Mail.com" }`
    - expect: HTTP 204
    - expect: response body is empty
    - expect: a new confirmation email arrives in Mailpit for `ana@mail.com`
  3. POST /auth/confirm-email with body `{ token: <previous> }`
    - expect: HTTP 400
  4. POST /auth/confirm-email with body `{ token: <newly emailed token> }`
    - expect: HTTP 204

#### 2.2. returns-204-and-sends-nothing-for-a-confirmed-email

**Covers AC:** #5
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/register for `ana@mail.com`, then POST /auth/confirm-email with the emailed token
    - expect: HTTP 204 on confirm-email
  2. POST /auth/resend-confirmation with body `{ email: "ana@mail.com" }`
    - expect: HTTP 204
    - expect: response body is empty
    - expect: no Mailpit message addressed to `ana@mail.com` after the settle delay (`expectNoMessageTo`)

#### 2.3. returns-204-and-sends-nothing-for-an-unknown-email

**Covers AC:** #5
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/resend-confirmation with body `{ email: "nobody@mail.com" }`
    - expect: HTTP 204
    - expect: response body is empty
    - expect: no Mailpit message addressed to `nobody@mail.com` after the settle delay (`expectNoMessageTo`)

### 3. POST /auth/confirm-email, POST /auth/resend-confirmation — request validation

**Setup:** same app, `cleanDatabase(app)` + `clearMailbox()` in `beforeEach`. No data is seeded. Implemented as a single `it.each` over the two rows below.

#### 3.1. returns-400-validation-error-on-path

**Covers AC:** #2
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/confirm-email with body `{ token: "not-a-token" }`
    - expect: HTTP 400
    - expect: body matches `{ error: "VALIDATION_ERROR" }`
  2. POST /auth/resend-confirmation with body `{ email: "not-an-email" }`
    - expect: HTTP 400
    - expect: body matches `{ error: "VALIDATION_ERROR" }`

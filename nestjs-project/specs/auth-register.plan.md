---
subproject: backend
runner: jest+supertest
scope: phase-02-auth-backend
si: SI-02.8
target_file: nestjs-project/test/auth-register.e2e-spec.ts
---

# POST /auth/register Test Plan

## Application Overview

`POST /auth/register` is the anonymous sign-up endpoint. It normalizes the email (trimmed and lowercased), hashes the password, and creates the user, their channel and an email-confirmation token in one transaction, then publishes the confirmation-requested event so the confirmation email is sent after commit without the request waiting for it. It answers 201 with the `User` representation (`emailConfirmedAt` and `channel.description` are `null`) and `Cache-Control: no-store`, 409 `EMAIL_ALREADY_EXISTS` when the normalized email is taken (including the concurrent-insert race), and 400 `VALIDATION_ERROR` when the body fails validation (password of 8–128 characters, valid email up to 254).

## Test Scenarios

### 1. with the mail server available

**Setup:** `beforeAll` boots the full app with `createE2eApp()` (`test/utils/create-e2e-app.ts`) against the test database and the Mailpit SMTP server; `beforeEach` runs `cleanDatabase(app)` (`test/utils/db-cleanup.ts`, truncates `users, channels, user_action_tokens, refresh_tokens`) and `clearMailbox()` (`test/utils/mailpit.ts`); `afterAll` closes the app. No data is seeded.

#### 1.1. returns-201-with-the-user-and-cache-control-no-store

**Covers AC:** #1, #8
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/register with body `{ email: "Ana@Mail.com ", password: "12345678" }`
    - expect: HTTP 201
    - expect: header `Cache-Control` is `no-store`
    - expect: body equals exactly `{ id: <string>, email: "ana@mail.com", emailConfirmedAt: null, createdAt: <string>, channel: { id: <string>, handle: "ana", name: "ana", description: null } }` (no `passwordHash` nor confirmation token)
    - expect: `createdAt` is an ISO-8601 UTC string (`new Date(createdAt).toISOString()` round-trips to the same value)
  2. Wait for a Mailpit message addressed to `ana@mail.com`
    - expect: a message arrives within the polling timeout

#### 1.2. delivers-the-confirmation-link-to-the-registered-address

**Covers AC:** #4
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/register with body `{ email: "ana@mail.com", password: "12345678" }`
    - expect: HTTP 201
  2. Wait for the Mailpit message addressed to `ana@mail.com`
    - expect: message HTML contains `${appConfig().frontendUrl}/confirm-email?token=`

#### 1.3. returns-409-for-an-email-that-differs-only-by-case

**Covers AC:** #2
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/register with body `{ email: "ana@mail.com", password: "12345678" }`
    - expect: HTTP 201
  2. POST /auth/register with body `{ email: "ANA@mail.com", password: "12345678" }`
    - expect: HTTP 409
    - expect: body equals `{ statusCode: 409, error: "EMAIL_ALREADY_EXISTS", message: "Email is already registered" }`

#### 1.4. returns-one-201-and-one-409-for-simultaneous-requests

**Covers AC:** #6
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. Send two POST /auth/register with body `{ email: "ana@mail.com", password: "12345678" }` concurrently (`Promise.all`)
    - expect: the sorted response statuses are `[201, 409]`
    - expect: DB holds exactly 1 `users` row, 1 `channels` row and 1 `user_action_tokens` row (`countAccountRows`)

#### 1.5. returns-400-validation-error-for-a-7-character-password

**Covers AC:** #3
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/register with body `{ email: "ana@mail.com", password: "1234567" }`
    - expect: HTTP 400
    - expect: body matches `{ statusCode: 400, error: "VALIDATION_ERROR" }`

### 2. with the mail server unreachable

**Setup:** `beforeAll` boots the app with `createE2eApp()` overriding the `mailConfig.KEY` provider with `{ ...mailConfig(), port: 1 }` so SMTP delivery fails; `beforeEach` runs `cleanDatabase(app)` (`test/utils/db-cleanup.ts`); `afterAll` closes the app. No data is seeded.

#### 2.1. still-returns-201-and-persists-the-account

**Covers AC:** #5
**Source:** auto
**Last sync:** 2026-12-16T10:46:22Z

**Steps:**
  1. POST /auth/register with body `{ email: "ana@mail.com", password: "12345678" }`
    - expect: HTTP 201
    - expect: DB holds exactly 1 `users` row, 1 `channels` row and 1 `user_action_tokens` row (`countAccountRows`)

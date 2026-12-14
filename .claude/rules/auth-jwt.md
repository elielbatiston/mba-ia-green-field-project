---
paths:
  - 'nestjs-project/src/auth/**'
description: 'JWT and refresh-token rotation rules'
---

# Auth / JWT Rules

## `jti` is mandatory in every signed token

Every JWT signed by the auth service must include a unique `jti` claim:

```typescript
import { randomUUID } from 'node:crypto';

await this.jwtService.signAsync({
  sub: user.id,
  jti: randomUUID(),
  typ: 'access', // refresh tokens also carry `fam`
});
```

JWT signatures are deterministic over `(header, payload, secret)`. Two tokens issued in the **same second** for the same `sub` / `family` produce **identical** strings without a `jti`, breaking refresh-token rotation (the "new" token equals the old one and is rejected as already used). The `iat` claim has 1-second resolution and is not enough.

This applies to access tokens, refresh tokens, and any short-lived verification token signed via `JwtService`. The one case that reuses a `jti` is the grace window below, which signs an existing token again on purpose.

## Refresh-Token Rotation

- Every refresh issues a new token in the same family (one family per login) and revokes the previous one.
- **Grace window:** 10 seconds (`AUTH_REFRESH_GRACE_TTL`) after a rotation, so a client request that raced it does not end the session. Within the window, return the **just-issued** token without creating a new one and without revoking the family.
- Presenting a rotated token **after** the window, or within it when its successor was already rotated and the family is still active, revokes the **entire family** and throws `TokenReuseDetectedException` (`TOKEN_REUSE_DETECTED`). The user's other families stay active.
- **Edge case:** if the family has been revoked (logout, password reset or reuse detection), the grace-window branch must throw `InvalidRefreshTokenException` instead of returning a token, so check the family before looking at the successor. Returning a token to a revoked session re-opens it.

## Logout

- Logout revokes every active refresh token of the user, in all families (all sessions).
- Subsequent uses of any of those tokens must fail with 401, including tokens that would otherwise fall into the grace window.

## Password Reset

- A successful password reset must revoke every active refresh token of the user (`RefreshTokensService.revokeAllForUser`, as in logout).
- Reset and email-confirmation tokens are opaque tokens issued by the same `ActionTokensService.issue(manager, userId, type)`. Do not duplicate it per flow; pass the `type`.

## Token TTL Types (`StringValue`)

`@nestjs/jwt`'s `signOptions.expiresIn` accepts either a number (seconds) or a `StringValue` from the `ms` package. This project's TTLs are numbers of seconds, which need no cast. A plain `string` from a config value will not type-check; if a TTL is ever a string, cast at the boundary where it enters the JWT API:

```typescript
import type { StringValue } from 'ms';

JwtModule.registerAsync({
  ...jwtConfig.asProvider(),
  useFactory: (config: ConfigType<typeof jwtConfig>) => ({
    secret: config.accessSecret,
    signOptions: { expiresIn: config.accessTtl as StringValue },
  }),
});
```

Do **not** widen the config field type to `string` — keep the cast localized to the JWT call site.

## JWT Guard

`JwtAuthGuard` is **not** registered as `APP_GUARD`, and there is no `@Public()` decorator. `JwtAuthModule` exports it and each protected route opts in with `@UseGuards(JwtAuthGuard)`, as described in `nestjs-controllers.md`. Keep both files in sync.

## Rate Limiting

- Rate limits apply to `/auth/*` only, through `AuthThrottlerGuard` on `AuthController` (`@UseGuards`). Do not register a throttler guard as `APP_GUARD`.
- Test suites are not throttled: `.env.test` sets high limits. The throttling e2e suite overrides `throttleConfig.KEY` with low ones.

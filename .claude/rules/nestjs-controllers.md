---
paths:
  - 'nestjs-project/**/*.controller.ts'
description: 'Controller conventions — REST compliance, no silent errors, prefer exception filters over try/catch'
---

# Controller Rules

## Authentication: Opt-in Guard

There is **no global authentication guard**. Routes are public by default, and a protected route opts in with `@UseGuards(JwtAuthGuard)`, reading the caller with `@CurrentUser()`:

```typescript
@Get('me')
@UseGuards(JwtAuthGuard)
getMe(@CurrentUser() user: { id: string }) { ... }
```

A module that uses the guard imports `JwtAuthModule` (`src/auth/jwt/`). Do not register `JwtAuthGuard` as `APP_GUARD` and do not add a `@Public()` decorator.

Because routes are public by default, a forgotten guard silently exposes a protected endpoint: decide per method when adding one, and cover each protected route with an e2e test that expects 401 without a token.

For auth-domain rules (`jti`, rotation, reuse detection, password reset) see `auth-jwt.md`; the decisions behind them are in `docs/decisions/technical-decisions-phase-02-auth.md`.

## REST Compliance

Controllers are the HTTP layer — they must follow the REST. When editing a controller, enforce:

- Use the correct HTTP method decorator (`@Get`, `@Post`, `@Patch`, `@Delete`) matching the operation semantics
- Return the correct status code: 201 only for a POST that creates a resource; an action POST returns 200 with `@HttpCode(200)` when it has a body (e.g. login) or 204 with `@HttpCode(204)` when it has none (e.g. logout); a DELETE with no body returns 204
- Use plural nouns in `@Controller('resources')` — e.g., `@Controller('users')`, not `@Controller('user')`
- Nest sub-resources: `@Controller('channels/:channelId/videos')`

## OpenAPI Documentation

Every controller must be documented with `@nestjs/swagger` decorators. A PR that adds or modifies an endpoint without OpenAPI annotations is incomplete — the exported `openapi.json` is the contract consumed by the Next.js frontend, and an undocumented endpoint silently degrades it.

### At the class level

Annotate the controller with `@ApiTags('resource')`, using the same plural noun as `@Controller(...)`:

```typescript
@ApiTags('auth')
@Controller('auth')
export class AuthController { ... }
```

### At the method level

Each handler must declare:

- `@ApiOperation({ summary, description })` — short `summary`, `description` explaining the effect of the call.
- One `@ApiResponse` for the success status (with `schema` when there is a body).
- One `@ApiResponse` for **each** predictable error status the endpoint can produce (400, 401, 403, 404, 409, …).

```typescript
@Post('register')
@ApiOperation({
  summary: 'Register a new user',
  description: 'Creates a new user account and sends an email confirmation link.',
})
@ApiResponse({
  status: 201,
  description: 'User registered successfully',
  schema: {
    properties: {
      id: { type: 'string', format: 'uuid' },
      email: { type: 'string', format: 'email' },
    },
  },
})
@ApiResponse({
  status: 409,
  description: 'Email already registered',
  schema: { $ref: getSchemaPath(ApiErrorEnvelope) },
})
```

### Error responses use the shared envelope

Error responses must reference the shared `ApiErrorEnvelope` DTO (`nestjs-project/src/common/openapi/api-error-envelope.dto.ts`) via `getSchemaPath(ApiErrorEnvelope)`. Do not invent ad-hoc error shapes and do not inline error schemas — every endpoint in the API returns the same error envelope, and the documentation must reflect that.

**One exception:** `GET /health`. Its 503 keeps the Terminus report as the body (handled by `src/health/terminus-exception.filter.ts`), because monitoring tools read that shape. Document it with the Terminus schema, not `ApiErrorEnvelope`.

`204 No Content` responses carry no body, so they must not declare a `schema`.

### Authenticated endpoints

Protected handlers (those with `@UseGuards(JwtAuthGuard)`) must include `@ApiBearerAuth('access-token')` so Swagger UI offers the Authorize button and includes the `Authorization: Bearer …` header in try-it-out calls. Handlers without the guard must **not** carry `@ApiBearerAuth` — that would falsely advertise the endpoint as requiring auth.

```typescript
@Get('me')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('access-token')
@ApiOperation({ summary: 'Get current user', ... })
getMe(@CurrentUser() user: { id: string }) { ... }
```

### Canonical example

`nestjs-project/src/auth/auth.controller.ts` is the reference implementation of the convention above — when in doubt about how to combine these decorators, mirror it.

## Error Handling

## Never Swallow Errors

Same principle as services: controllers must never catch an error and silently return a fallback value. Errors must always result in a proper HTTP error response.

## Prefer Exception Filters Over try/catch

Controllers should not wrap calls in `try/catch`. Instead, let exceptions thrown by services propagate naturally — NestJS exception filters will catch them and return the appropriate HTTP response.

This keeps controllers thin and error handling centralized.

## Bad: try/catch in controller

```typescript
@Get(':id')
async findOne(@Param('id') id: string) {
  try {
    return await this.usersService.findById(id);
  } catch (error) {
    return { message: 'Something went wrong' }; // silent, untyped, wrong status code
  }
}
```

## Good: let exception filters handle it

```typescript
@Get(':id')
async findOne(@Param('id') id: string) {
  return this.usersService.findById(id);
  // if service throws a domain exception, the exception filter maps it to the proper HTTP response
}
```

## The Rule

- Controllers should not contain `try/catch` blocks — delegate error handling to exception filters
- Services throw domain exceptions (custom `Error` subclasses) — never NestJS HTTP exceptions. Exception filters map domain exceptions to proper HTTP responses
- If a controller-specific transformation is truly needed (rare), apply a filter at the controller or method level with `@UseFilters()` instead of inline try/catch
- Never return manually crafted error objects (`{ error: '...' }`) — always throw so the filter layer controls the response format
- Apply `ValidationPipe` globally or per-route

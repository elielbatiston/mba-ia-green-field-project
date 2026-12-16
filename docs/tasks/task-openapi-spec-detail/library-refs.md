---
libs:
  "@nestjs/swagger":
    version: "^11.4.8"
    context7_id: "/nestjs/swagger"
    fetched_at: "2026-12-16T09:19:23-03:00"
sources_mtime:
  docs/decisions/technical-decisions-openapi-spec-detail.md: "2026-12-16 09:18:37.761420861 -0300"
---

# Library References

### @nestjs/swagger

_Context7 serves 11.4.7, the closest indexed release to the installed 11.4.8. Cookie-auth excerpts come from `/nestjs/docs.nestjs.com`._

**Used by:** openapi-spec-detail/TD-01 (per-response `error` enum), openapi-spec-detail/TD-02 (cookie security scheme).

#### `ApiResponse(options, { overrideExisting })` (TD-01)

- `options` holds `status` (a number, `'default'` or `'1XX'`–`'5XX'`) and `description`. It also holds either `type`/`isArray` or the **schema host** variant `schema: SchemaObject & Partial<ReferenceObject>`.
- `ApiResponseOptions` extends `ResponseObject` (without `description`), so `headers` (e.g. `Set-Cookie`, `Retry-After`) can be passed directly.
- Repeated decorators with the same status merge their descriptions and examples. A class-level `@ApiResponse` is the default for every route unless a route overrides it.
- With `{ overrideExisting: false }`, the decorator is skipped when the target already has a response for that status.

```typescript
export function ApiResponse(
  options: ApiResponseOptions,
  { overrideExisting } = { overrideExisting: true }
): MethodDecorator & ClassDecorator
```

**Per-response enum pattern (TD-01):** keep the shared envelope through `$ref` and narrow `error` per response:

```typescript
@ApiResponse({
  status: 401,
  schema: {
    allOf: [
      { $ref: getSchemaPath(ApiErrorEnvelope) },
      { properties: { error: { type: 'string', enum: ['INVALID_CREDENTIALS', 'EMAIL_NOT_CONFIRMED'] } } },
    ],
  },
})
```

This is wrapped in a custom decorator in `src/common/openapi/` (with `applyDecorators`) that reads `code` from the exception classes. Every `$ref` target must be registered, through `@ApiExtraModels` or `extraModels` in `SwaggerModule.createDocument`.

#### `getSchemaPath(model)`

```typescript
export function getSchemaPath(model: string | Function): string
// getSchemaPath(Cat) -> "#/components/schemas/Cat" (uses the @ApiSchema({ name }) name when present)
```

#### Cookie authentication (TD-02)

Register the scheme on the document builder. Then apply it per handler or per controller:

```typescript
const config = new DocumentBuilder()
  .addCookieAuth('refresh_token', { type: 'apiKey', in: 'cookie', name: 'refresh_token' }, 'refresh-cookie');

@ApiCookieAuth('refresh-cookie')   // on /auth/refresh and /auth/logout handlers
```

- `addCookieAuth(cookieName, options, securityName)` produces `components.securitySchemes[securityName] = { type: 'apiKey', in: 'cookie', name: cookieName }`.
- `@ApiCookieAuth(name)` adds `security: [{ [name]: [] }]` to the operation. openapi-typescript emits no type for security schemes, so openapi-fetch callers do not change.

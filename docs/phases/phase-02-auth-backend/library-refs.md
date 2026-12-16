---
libs:
  "argon2":
    version: "^0.45.2"
    context7_id: "/ranisalt/node-argon2"
    fetched_at: "2026-12-16T07:35:54-03:00"
  "@nestjs/jwt":
    version: "^11.0.2"
    context7_id: "/nestjs/jwt"
    fetched_at: "2026-12-16T07:35:54-03:00"
  "@nestjs-modules/mailer":
    version: "^4.0.0"
    context7_id: "/nest-modules/mailer"
    fetched_at: "2026-12-16T07:35:54-03:00"
  "nodemailer":
    version: "^9.1.1"
    context7_id: "/nodemailer/nodemailer"
    fetched_at: "2026-12-16T07:35:54-03:00"
  "handlebars":
    version: "^4.7.10"
    context7_id: "/handlebars-lang/handlebars.js"
    fetched_at: "2026-12-16T07:35:54-03:00"
  "class-validator":
    version: "^0.15.1"
    context7_id: "/typestack/class-validator"
    fetched_at: "2026-12-16T07:35:54-03:00"
  "class-transformer":
    version: "^0.5.1"
    context7_id: "/typestack/class-transformer"
    fetched_at: "2026-12-16T07:35:54-03:00"
  "cookie-parser":
    version: "^1.4.7"
    context7_id: "/expressjs/express"
    fetched_at: "2026-12-16T07:35:54-03:00"
  "@nestjs/throttler":
    version: "^6.8.0"
    context7_id: "/nestjs/throttler"
    fetched_at: "2026-12-16T07:35:54-03:00"
  "@nestjs/event-emitter":
    version: "^3.1.0"
    context7_id: "/nestjs/docs.nestjs.com"
    fetched_at: "2026-12-16T07:35:54-03:00"
  "@nestjs/schedule":
    version: "^6.1.3"
    context7_id: "/nestjs/docs.nestjs.com"
    fetched_at: "2026-12-16T07:35:54-03:00"
  "@nestjs/swagger":
    version: "^11.4.8"
    context7_id: "/nestjs/swagger"
    fetched_at: "2026-12-16T07:35:54-03:00"
sources_mtime:
  docs/decisions/technical-decisions-auth-backend.md: "2026-12-16 07:33:00.737091427 -0300"
---

# Library References

### argon2

Usage surface (TD-01): Argon2id password hashing and verification; OWASP minimum 19 MiB memory, 2 iterations.

```typescript
import * as argon2 from 'argon2';

const hash = await argon2.hash(password, { type: argon2.argon2id });
const ok = await argon2.verify(hash, password); // true | false; throws only on internal failure
```

- Argon2id is already the default `type`; defaults (0.45.2 typings) are `timeCost=3`, `memoryCost=65536` KiB (64 MiB), `parallelism=4` — above the OWASP minimum, and the README says not to lower them for password hashing.
- `type` is the numeric constant (`argon2.argon2id`), not the string `'argon2id'`.
- Output is a PHC string carrying its own params/salt; `verify` needs no options. `needsRehash(hash, options)` reports when stored params are outdated.
- `verify` returning `false` is a mismatch; a thrown error is an internal failure (e.g. malformed hash) — handle separately.
- Native addon with prebuilds; Docker image must match a supported platform or have build tools.

### @nestjs/jwt

Usage surface (TD-02, TD-09, TD-26, TD-27): custom guards (no Passport); access and refresh tokens are JWTs signed with two different secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`), each carrying a `typ` claim.

```typescript
const token = await this.jwt.signAsync(
  { sub: userId, typ: 'access' },
  { secret: this.cfg.accessSecret, expiresIn: this.cfg.accessTtl },
);
const payload = await this.jwt.verifyAsync<AccessPayload>(token, { secret: this.cfg.accessSecret });
```

- `sign/signAsync/verify/verifyAsync` options accept `secret`, `privateKey`, `publicKey` to override module-level options per call — this is what allows one `JwtModule` with two secrets.
- `secretOrKeyProvider` cannot be overridden per call; an async provider makes the sync `sign()`/`verify()` throw.
- `verify*` rejects on bad signature/expiry (jsonwebtoken errors) — map them to the domain 401 in the guard.
- TD-26: stay on `^11.0.2`; v12 is ESM-only and incompatible with this CommonJS build/Jest setup.

### @nestjs-modules/mailer

Usage surface (TD-05, TD-17): `MailerModule.forRootAsync` with SMTP transport from the mail config namespace, `HandlebarsAdapter` templates, `MailerService.sendMail({ template, context })` called from an event listener after commit.

```typescript
import { HandlebarsAdapter } from '@nestjs-modules/mailer/adapters/handlebars.adapter';

MailerModule.forRootAsync({
  inject: [mailConfig.KEY],
  useFactory: (mail: ConfigType<typeof mailConfig>) => ({
    transport: { host: mail.host, port: mail.port, secure: false },
    defaults: { from: mail.from },
    template: { dir: join(__dirname, 'templates'), adapter: new HandlebarsAdapter(), options: { strict: true } },
  }),
});
```

- `sendMail({ to, subject, template: 'confirm-email', context: {...} })` — the `.hbs` extension is appended automatically.
- **4.0.0 gotcha:** the package root does not export `HandlebarsAdapter`; import from `@nestjs-modules/mailer/adapters/handlebars.adapter` (some samples import it from the root — that fails on 4.0.0).
- `new HandlebarsAdapter(helpers?, config?)` takes custom helpers; partials go under `options.partials.dir`.
- `template.dir` resolves relative to the compiled file; `.hbs` files must be copied to `dist` (Nest CLI assets).
- 4.0.0 also exports `MailerTestModule`/`TestMailbox`/`MailerError` types — available for tests.
- Peer deps: `nodemailer >=8.0.5` (TD-26), `handlebars >=4.7.10`.
- Docs note: Context7 has no index for 4.0.0; current docs served, import paths cross-checked against installed 4.0.0.

### nodemailer

Usage surface (TD-05, TD-26): SMTP transport underneath the mailer module (Mailpit/MailHog locally, any SMTP in production).

```typescript
const transport = { host: 'mailpit', port: 1025, secure: false };
const prod = { host: 'smtp.example.com', port: 587, tls: { rejectUnauthorized: true, minVersion: 'TLSv1.2' } };
```

- `secure: true` only for port 465; for every other port use `false` — Nodemailer still upgrades via STARTTLS when the server supports it.
- `createTransport(options, defaults)` is the entry point; the mailer module calls it from `transport`.
- Host must be the Compose service name (e.g. `mailpit`), never `localhost`.
- TD-26: pin `^9.1.x`; v10 is ESM-only.

### handlebars

Usage surface (TD-05): email templates rendered by the mailer's `HandlebarsAdapter` with `strict: true`.

```handlebars
<p>Hello {{name}}</p>
<a href="{{confirmUrl}}">Confirm your email</a>
```

- `{{value}}` HTML-escapes; `{{{value}}}` does not — never use triple braces for user-provided data (names, nicknames).
- `strict: true` throws on any missing property, so `context` must include every key the template references.
- Helpers via `new HandlebarsAdapter({ helperName: fn })`; `Handlebars.SafeString` marks trusted HTML.
- Docs note: Context7 served 4.7.8 (closest indexed of the 4.7 line) for 4.7.10.

### class-validator

Usage surface (TD-06, TD-20, TD-23): DTO validation with decorators; validation failures mapped by a custom `exceptionFactory` to `{ statusCode, error, message }`.

```typescript
export class RegisterDto {
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @Length(8, 128) password!: string;
}
```

- `ValidationError`: `{ property, value?, constraints?: { [validatorName]: message }, children? }`; `constraints` is absent on nodes that only have `children` (nested DTOs) — walk children when flattening.
- With `whitelist` + `forbidNonWhitelisted`, an unknown property yields constraint key `whitelistValidation` with message `property <name> should not exist`.
- `ValidationPipe` sets `validationError.target = false` by default; `value` exposure is controlled by `validationError.value`.
- Pipe options used here: `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`, `exceptionFactory: (errors: ValidationError[]) => any`.

### class-transformer

Usage surface (TD-06, TD-18): input normalization on DTOs (email trim + lowercase) before validation; requires `ValidationPipe({ transform: true })`.

```typescript
@Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
@IsEmail()
email!: string;
```

- `@Transform` callback receives `{ value, key, obj, type, options }`; guard non-string input since it runs before validation.
- `{ toClassOnly: true }` restricts the transform to plain→class (request input).
- `@Type(() => X)` is needed for nested objects/dates to be instantiated.
- 0.5.1 docs show `plainToClass`/`classToPlain` as the main functions.

### cookie-parser

Usage surface (TD-11): refresh JWT in the `refresh_token` HttpOnly cookie (`SameSite=Strict`, `Path=/auth`, `Secure` only in production); read via `req.cookies`.

```typescript
app.use(cookieParser()); // in main.ts — populates req.cookies (req.signedCookies when a secret is passed)

res.cookie('refresh_token', token, { httpOnly: true, sameSite: 'strict', path: '/auth', secure: isProd, maxAge: ttlMs });
res.clearCookie('refresh_token', { httpOnly: true, sameSite: 'strict', path: '/auth', secure: isProd });
```

- `res.cookie` `maxAge` is in **milliseconds** (Express converts it to `expires` + seconds `Max-Age`); `JWT_REFRESH_TTL` is in seconds — multiply by 1000.
- `path` defaults to `'/'` — set `'/auth'` explicitly on both `cookie` and `clearCookie`, or the browser won't clear it.
- `clearCookie` drops `maxAge` and sets `expires: new Date(1)`; other attributes must match the original cookie.
- `signed: true` requires `cookieParser(secret)`, else Express throws.
- Docs note: no Context7 entry for `cookie-parser`; content from Express docs/source (`/expressjs/express`, project runs Express 5.2.1).

### @nestjs/throttler

Usage surface (TD-08, TD-21): two named throttlers — `default` 10/60s and `strict` 5/60s, per IP, in memory — applied only to `AuthController` via `@UseGuards(ThrottlerGuard)` (not `APP_GUARD`).

```typescript
ThrottlerModule.forRoot([
  { name: 'default', ttl: 60_000, limit: 10 },
  { name: 'strict', ttl: 60_000, limit: 5 },
]);

@Throttle({ strict: { limit: 5, ttl: 60_000 } })
@Post('login')
login() {}
```

- `ttl` is in **milliseconds** (since v5).
- With named throttlers, `@SkipThrottle()` / `@Throttle()` must be keyed by name — bare `@SkipThrottle()` skips nothing.
- Every named throttler applies to every guarded route; to limit `strict` to some routes, skip it at class level with `@SkipThrottle({ strict: true })` and re-enable per route with `@SkipThrottle({ strict: false })`.
- `SkipThrottle` signature: `(skip?: Record<string, boolean>) => MethodDecorator & ClassDecorator`.
- Module options also accept `getTracker`, `skipIf`, `ignoreUserAgents`.

### @nestjs/event-emitter

Usage surface (TD-17 revision): after the registration transaction commits, the service emits an event; an async `@OnEvent` listener sends the email so the response doesn't wait for SMTP and failures are logged there.

```typescript
this.eventEmitter.emit('user.registered', new UserRegisteredEvent(userId, email, token));

@OnEvent('user.registered', { async: true })
async handleUserRegistered(event: UserRegisteredEvent) { /* sendMail */ }
```

- `EventEmitterModule.forRoot()` once in the root module; global by default. Listeners are registered in `onApplicationBootstrap`.
- `OnEventOptions.suppressErrors` defaults to `true` — listener errors are logged, not rethrown.
- **Version gotcha:** current docs list a `priority` option; it is not in installed 3.1.0 (`prependListener`/`suppressErrors` only).
- `forRoot` options: `wildcard`, `delimiter`, `maxListeners`, `ignoreErrors`, etc.
- Docs note: no dedicated Context7 entry; content from NestJS docs `content/application/events.md` (current), checked against 3.1.0 typings.

### @nestjs/schedule

Usage surface (TD-24, TD-26): a daily cron deleting refresh-token and email-token rows expired for more than 7 days.

```typescript
@Cron(CronExpression.EVERY_DAY_AT_3AM, { name: 'auth-token-cleanup', waitForCompletion: true })
async purgeExpiredTokens() { /* delete rows where expires_at < now() - 7 days */ }
```

- `ScheduleModule.forRoot()` in **one** module only — each extra import re-registers every `@Cron` handler (jobs run N times).
- Jobs start in `onApplicationBootstrap`.
- `@Cron` methods are wrapped in try/catch; exceptions are logged, not propagated.
- Options (6.1.3): `name`, `timeZone` or `utcOffset` (not both), `waitForCompletion`, `disabled`.
- TD-26: stay on `^6.1.3`; v12 is ESM-only.
- Docs note: `/nestjs/schedule` had only install notes; API content from NestJS docs `content/application/task-scheduling.md`, checked against 6.1.3 typings.

### @nestjs/swagger

Usage surface (TD-28): Swagger UI at `/docs` + JSON at `/docs-json` outside production; OpenAPI exported to `nestjs-project/openapi.json`; CLI plugin for DTO introspection; `getSchemaPath` for error/union schemas.

```typescript
const config = new DocumentBuilder().setTitle('StreamTube API').setVersion('1.0').addBearerAuth().addCookieAuth('refresh_token').build();
const document = SwaggerModule.createDocument(app, config);
if (!isProd) SwaggerModule.setup('docs', app, document, { jsonDocumentUrl: 'docs-json' });
```

- `addBearerAuth()` defaults to `{ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }`, name `'bearer'`.
- `addCookieAuth(cookieName = 'connect.sid', options, securityName = 'cookie')` — first arg is the cookie name, unlike other helpers.
- CLI plugin in `nest-cli.json` → `compilerOptions.plugins: [{ name: '@nestjs/swagger', options: { introspectComments: true } }]`; default DTO suffixes `.dto.ts`/`.entity.ts`.
- `getSchemaPath(Model)` → `#/components/schemas/<name>` (respects `@ApiSchema({ name })`); models used only via `$ref` must be registered with `@ApiExtraModels(...)`.
- Docs note: served 11.4.7 (closest indexed) for 11.4.8.

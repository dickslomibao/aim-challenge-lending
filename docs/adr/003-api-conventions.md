# ADR-003: API conventions: errors, sign-in, money

Status: Accepted (2026-11-28)

## Context
The API needs one error format the UI can map to messages, a way to know the caller before
WhiteBank's identity module is integrated, and safe handling of peso amounts.

## Decision
- R1: Every error response is RFC 9457 `application/problem+json` with `type`, `title`,
  `status`, a short generic `detail` (always present), a stable machine `code` (e.g. `forbidden`, `email_taken`,
  `validation`), and for validation an `errors` array of `{ field, code }`.
- R2: The UI maps `code` (and `errors[].code`) to translated messages; it never shows `detail`
  verbatim to users.
- R3: Staff sign in with email and password (`POST /auth/login`). Passwords are stored only as
  salted scrypt hashes and compared in constant time; sign-in has two rate limits: per
  account across all addresses (`LOGIN_ACCOUNT_RATE_LIMIT`), and per account and client address
  (`LOGIN_RATE_LIMIT`). The API trusts `X-Forwarded-For` only from the backoffice, which proves
  itself with `X-Internal-Proxy` = `INTERNAL_PROXY_SECRET` (at least 32 characters, not a
  placeholder, else ignored); otherwise it uses the connection address. Success returns
  an HS256 JWT (`sub` = user id, `tid` = tenant, 8 h) signed with `AUTH_SECRET`, which must be
  set, at least 32 characters and not a placeholder (only automated tests may omit it). Every other
  endpoint requires `Authorization: Bearer <token>`, except `GET /health` (liveness, no data). Missing/invalid/expired → 401
  `unauthenticated`; wrong email or password → 401 `invalid_credentials` (never say which);
  inactive user → 401 `user_inactive`. The backoffice keeps the token in an httpOnly cookie and
  only its server sends it. Seeded and invited users get `DEFAULT_USER_PASSWORD` (12345678 in
  the demo). SSO/MFA via the WhiteBank identity module (PRD LND-PLT-001) is out of MVP scope.
- R4: Endpoints declare a permission key with `@RequirePermission(...)`; the guard checks keys,
  never role names. No permission → 403 `forbidden`.
- R5: Money is a decimal string in JSON (`"1000000.00"`), `numeric(15,2)` in PostgreSQL and
  decimal.js in code. Never a JavaScript float.
- R6: Swagger (`/docs`) is a local development tool: mounted only with `SWAGGER_ENABLED=true` and
  never when `NODE_ENV=production`, because it pre-fills the demo sign-in.

## Consequences
Easier: one error shape everywhere; moving to SSO later replaces sign-in and the token
resolver only. Harder: every client must parse problem details and decimal strings.

## Alternatives considered
- **Ad-hoc error bodies, or Nest's default `{ statusCode, message }`.** No stable code to
  translate, and validation messages would leak English server text into the UI.
- **Server sessions in a store (e.g. Redis) instead of a JWT.** Easy to revoke, but it adds a store.
  Here the guard re-resolves the user on every request, so deactivation still takes effect
  immediately while the token stays stateless.
- **Checking role names in guards.** Simpler at first, but every new or edited role would need code.
  Permission keys let the tenant admin compose roles.
- **Money as `number` or integer centavos in JSON.** `number` loses precision, and centavos would
  need conversion at every boundary. Decimal strings keep one exact representation (see ADR-006).

## Revisit when
- WhiteBank's identity module (SSO/MFA, PRD LND-PLT-001) is available: replace R3's sign-in and
  the token resolver, and keep R4.
- Tokens must be revocable before expiry (e.g. a stolen session): add a server-side deny list or
  short-lived tokens with refresh.

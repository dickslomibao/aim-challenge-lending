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
- R6: Swagger (`/docs`) is a local development tool: mounted only with `SWAGGER_ENABLED=true` and
  never when `NODE_ENV=production`, because it pre-fills the demo sign-in.
- R5: Money is a decimal string in JSON (`"1000000.00"`), `numeric(15,2)` in PostgreSQL and
  decimal.js in code. Never a JavaScript float.

## Consequences
Easier: one error shape everywhere; moving to SSO later replaces sign-in and the token
resolver only. Harder: every client must parse problem details and decimal strings.

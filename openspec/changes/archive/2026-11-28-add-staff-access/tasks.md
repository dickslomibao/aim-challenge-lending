## 1. Decisions and contracts
- [x] 1.1 ADR-002 state management, ADR-003 API conventions
- [x] 1.2 Core: RequirePermission, CurrentUser, PermissionsGuard, PRINCIPAL_RESOLVER, problem details
- [x] 1.3 Base: entities, permission catalog (with titles), DTOs
- [x] 1.4 Backoffice: UI types, API DTO mappers and query keys, Zod form schema

## 2. API
- [x] 2.1 Migration for the access tables; idempotent seed with fixed UUIDs
- [x] 2.2 AccessService: me, list users (current limit), invite, update, set status, roles, permissions
- [x] 2.3 Controller with permission keys; caller resolved by the permissions guard
- [x] 2.4 TypeORM wiring, data source, db scripts, health endpoint
- [x] 2.5 Password hashes (migration + seed + invite default), POST /auth/login with throttling, Bearer token guard; `X-User-Id` no longer identifies anyone; `/health` stays public

## 3. Backoffice
- [x] 3.1 shadcn components in packages/ui; shared page header
- [x] 3.2 Users and roles route with Users, Roles and Permissions tabs
- [x] 3.3 Users table with search, role filter, empty state; side panel form (invite/edit)
- [x] 3.4 Role cards with permission titles and View/Manage badges; read-only catalog tab
- [x] 3.5 Query provider, server prefetch + HydrationBoundary, API client and /api proxy
- [x] 3.6 Session context from /me
- [x] 3.6a Sign-in page and server action, session cookie, redirect to /login without session, Sign out in the user menu (replaces the demo switcher)
- [x] 3.7 Real mutations with success and error messages, API field errors on the form
- [x] 3.8 Hide actions without users.manage; no-access state without users.view
- [x] 3.9 All text in messages/en.json

## 4. Tests
- [x] 4.1 Unit: schema rules, filter/summary; catalog and seed rules tested against the real catalog and seed in packages/base (4.25)
- [x] 4.2 Unit: actions send the right method/body and map validation, conflict, forbidden
- [x] 4.3 e2e: /me for Leo (identity cases move to 4.14)
- [x] 4.4 e2e: Paolo GET /users 403; Rina POST /users 403 and nothing created
- [x] 4.5 e2e: invite persists; duplicate email (any case) 409; approver without limit 400; limit above max 400
- [x] 4.6 e2e: raising Rina's limit closes the old row and lists the new value
- [x] 4.7 e2e: self deactivation 409; last admin role change 409; allowed with a second admin
- [x] 4.8 Component: manager sees Invite and Users first; switch to Roles; read-only viewer sees no actions; no access without users.view
- [x] 4.9 Component: limits only for approvers, search, role filter, empty state and clear
- [x] 4.10 Component: edit panel prefilled; client validation; successful save closes panel and lists ₱150,000; rejected save shows email error and list unchanged; rule conflict toast
- [x] 4.11 Component: Approver card shows ₱100,000, ₱1,000,000 and 2 users; role card levels; catalog tab without role columns or controls; tabs hidden without view permissions
- [x] 4.12 Component: user menu shows the user; Sign out calls the action
- [x] 4.14 e2e: seeded user signs in with 12345678; wrong password and unknown email both 401 invalid_credentials; inactive 401; invited user signs in with 12345678; missing token 401; deactivated after sign-in 401
- [x] 4.15 Component: sign-in form has an account dropdown and password (no email field); choosing an account signs in; wrong password shows the error; both fields required
- [x] 4.18 Component: with DEMO_LOGIN=off the form shows a work email field (no dropdown), signs in with the typed email, validates it
- [x] 4.17 Manual: test login note shown in demo mode; logo and name above the form on phones and tablets
- [x] 4.16 Manual: not signed in → /login; sign in; sign out
- [x] 4.13 Manual: API + backoffice on Postgres, walk every scenario (desktop and phone)

## 4b. Code review fixes
- [x] 4.20 Login rate limit per account and client address (backoffice forwards X-Forwarded-For); e2e: one account at the limit does not block another; another address is not blocked
- [x] 4.21 Per-tenant advisory lock around user writes; e2e: an edit waits for the lock; concurrent admin removal and limit changes keep one admin and one current limit
- [x] 4.22 Limits stay decimal strings in the UI; component test: editing only the name keeps ₱100,000.50
- [x] 4.23 /api proxy refuses auth/*, cross-origin and non-JSON writes; route tests
- [x] 4.24 Form needs a limit for roles granting application.approve (not by name); schema test
- [x] 4.25 Jest unit tests in packages/core (guard, token parsing, validation) and packages/base (password, real catalog and seed rules, login tracker)

- [x] 4.26 Second review: per-account login cap across addresses; X-Forwarded-For trusted only with INTERNAL_PROXY_SECRET; e2e: forged header ignored, rotating trusted addresses still capped per account
- [x] 4.27 Second review: /api proxy allowlist (me, users, roles, permissions); route tests for AUTH/Auth, unlisted and dot-segment paths

- [x] 4.28 Fourth review: placeholder or short INTERNAL_PROXY_SECRET is ignored (shared isUsableSecret with AUTH_SECRET); unit test

- [x] 4.29 Fifth review: ESLint config and lint script in packages/core and packages/base (typed raw query results); X-Real-IP only with TRUST_X_REAL_IP=true; tests

- [x] 4.30 Sixth review: Swagger only with SWAGGER_ENABLED=true and never in production (ADR-003 R6); decimal.js for UI money checks and display; Swagger examples on all user DTOs; tests

- [x] 4.31 Seventh review: every problem response (API and proxy) carries a generic detail; filter tests; AGENTS.md lists all API bootstrap files

- [x] 4.32 Eighth review: client errors from Express/body-parser keep their 4xx status and a named code (413 payload_too_large, 400 malformed_body); fixed titles that never echo request text; proxy answers 502 upstream_unavailable when the API is down; unit, route and e2e tests

- [x] 4.33 Ninth review: one title per problem code across the API filter, problems.* and the proxy (Not Found, Unsupported Media Type)

## 5. Docs
- [x] 5.2 ADR-003 R3 rewritten for password sign-in; AGENTS.md identity section; .env.example AUTH_SECRET, DEFAULT_USER_PASSWORD
- [x] 5.1 AGENTS.md: feature folders, data flow, simulation boundary, commands; .env.example files

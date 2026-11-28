## Why
F1 and F2 depend on staff roles, permissions and approval authority (PRD 4.1, LND-PLT-001,
LND-WF-004: Rina Aquino approves Joel Reyes within her ₱1,000,000 authority), and the challenge
requires backend-enforced roles and authority limits. The tenant administrator needs one simple
place to see and manage who can do what.

## What Changes
- Configuration › Users and roles in the backoffice, with our own simple layout (not the
  prototype's), in three tabs:
  - **Users**: search, role filter, table, one side panel to invite or edit (name, email, role,
    approval limit for approvers, active switch).
  - **Roles**: one card per role listing its permission titles, each marked View or Manage;
    approver cards show the limits in use.
  - **Permissions**: read-only catalog (title, description, key, level), grouped by area.
- Data model (docs/ERD.md): permissions are data; roles are seeded templates; the API checks
  permission keys, never role names. PostgreSQL tables for tenants, users, roles, permissions,
  role_permissions, user_roles and effective-dated authority_limits, with a migration and an
  idempotent seed of the demo cast.
- NestJS endpoints `GET /me`, `GET/POST /users`, `PATCH /users/:id`, `PATCH /users/:id/status`,
  `GET /roles`, `GET /permissions`, guarded by permission keys; RFC 9457 problem details.
- Server rules: unique email per tenant, approver limit ₱1–₱10,000,000, limit history, no
  self-deactivation, the last active user with `users.manage` keeps it.
- Password sign-in: every user has a salted hash; seeded and invited users get the default
  password `12345678` (`DEFAULT_USER_PASSWORD`). `POST /auth/login` (rate limited) returns a
  signed session token; every other endpoint requires `Authorization: Bearer`. The backoffice
  has a sign-in page (account dropdown of the seeded staff + password), keeps the token in an httpOnly cookie, and offers Sign out.
- Backoffice state: TanStack Query on top of Server Components (prefetch + hydrate), a
  same-origin `/api/*` proxy, a session context, permission-aware actions, real success and
  error messages.
- ADR-002 (state management) and ADR-003 (API conventions).

## Capabilities
### New Capabilities
- `user-role-administration`: viewing and managing staff users, roles, permissions and
  authority limits, enforced by the API.
- `staff-identity`: password sign-in, session tokens, `/me`, sign-in and sign-out in the backoffice.

### Modified Capabilities
None.

## Impact
- `packages/core`: permission decorator and guard, current-user decorator, problem details.
- `packages/base`: `access` module (entities, catalog, DTOs, service, controller), migration, seed.
- `packages/ui`: shadcn tabs, table, badge, select, label, switch, sonner, field.
- `apps/api`: TypeORM wiring, data source, db scripts, e2e tests on a local Postgres test DB.
- `apps/backoffice`: users-roles feature, query provider, API client and proxy, session,
  sign-in page and sign-out, page header, component tests. The demo user switcher and the
  `X-User-Id` header are removed.
- Dependencies: @nestjs/jwt, react-hook-form, zod, @hookform/resolvers, sonner, @tanstack/react-query,
  server-only, dotenv; Testing Library + jsdom (dev).

## Out of scope
- SSO/MFA and the WhiteBank identity module (LND-PLT-001), password change and reset, forcing
  a new password on first sign-in, the role editor (`roles.manage` exists but no screen),
  per-user permissions, maker-checker on configuration changes (LND-PC-005), audit log,
  pagination, and notifications (LND-NTF-001 to 003): no invite email is sent; the dispatch
  point is marked in `AccessService.invite`.

## History
Combines the earlier changes `add-users-roles-config-ui` (screen on mock data) and
`add-users-roles-api` (API and wiring); both were verified (APPROVE) before being merged here.
Renamed from `add-users-roles` to `add-staff-access` once password sign-in and sessions were
added, so the name covers users, roles, permissions, limits and sign-in.

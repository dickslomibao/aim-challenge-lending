## Context
The data model in docs/ERD.md: permissions are data, roles are seeded templates, one
role per user, authority limits are effective-dated rows. UI first, then API, now one change.

## Decisions
- **Placement (ADR-001)**: entities, service, controller, migration and seed in
  `packages/base` (`access/`, `migrations/`); reusable `@RequirePermission`, `PermissionsGuard`,
  `@CurrentUser` and problem details in `packages/core`. Core defines `PRINCIPAL_RESOLVER`;
  base provides it, so core never imports base.
- **Screen**: tabs separate users, roles and permissions; editing happens in one side panel;
  roles and the catalog are read-only. Permission titles are what role cards show.
- **Feature folder** `apps/backoffice/src/features/users-roles/`: `types.ts` (UI shapes),
  `api.ts` (API DTOs, mappers, query keys), `data.ts` (server loaders), `queries.ts` (browser
  queries), `actions.ts` (mutations → `ActionResult`), `schema.ts` (Zod form rules),
  `filter.ts` (pure search/summary logic), `components/`.
- **State (ADR-002)**: the page prefetches with TanStack Query on the server and hydrates;
  client components use `useQuery`/`useMutation` through `/api/*`; success invalidates the
  feature's keys; the session comes from `/me` via `SessionProvider` / `useCan`.
- **Identity (ADR-003)**: passwords hashed with scrypt (Node crypto, per-user salt, constant-time
  compare); `POST /auth/login` returns an HS256 JWT (`sub`, `tid`, 8 h, `AUTH_SECRET`), rate
  limited with @nestjs/throttler. The backoffice stores the token in an httpOnly, SameSite=Lax
  cookie and sends it as `Authorization: Bearer` from the server only (Server Components, Server
  Actions, `/api/*` proxy). Missing/invalid/expired token → 401 `unauthenticated`; wrong
  credentials → 401 `invalid_credentials` (same answer for unknown email); inactive → 401
  `user_inactive`. The shell redirects to `/login` without a valid session.
- **Errors (ADR-003)**: problem+json with a stable `code` and field `errors`; the UI maps codes
  to messages (field errors on the form, rule conflicts as toasts).
- **Money (ADR-003)**: decimal strings in JSON, `numeric(15,2)` in the DB, decimal.js in the
  API; the UI keeps the decimal string and shows centavos when present (₱100,000.50).
- **Rules**: approval limit required iff the role grants `application.approve` (permission, not
  role name); changing it closes the current row and opens a new one; no self-deactivation;
  the last active `users.manage` holder cannot lose it.

## Risks
- One shared default password is weak → acceptable for the demo; forcing a change on first
  sign-in is listed out of scope and in the design notes.
- Client validation could drift from the API → the API stays the authority and its field codes
  are mapped back onto the form.

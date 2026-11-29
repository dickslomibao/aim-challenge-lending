## Context
See proposal.md for why. Today:
- Application steps are inserted into `application_events` from four places:
  `ApplicationsService` (submitted, decided), and private `event()` helpers in `BookingService` and
  `ReferralService`. Most run inside the transaction of the step; one (`signature_failed`) is
  written on `db.manager` outside a transaction.
- User changes go through `AccessService.invite()` and `update()` (status changes call `update()`),
  each in one transaction that already locks the tenant (`lockTenant`).
- Sign-in is `AccessService.login()`: no transaction; an unknown email and a wrong password give
  the same 401.
- Simulator switches are `PATCH /simulated-services/:key` in `decisioning.controller.ts`, which
  calls the in-memory `SimulatorControl` (port; the registry lives in `apps/api`).
- The sidebar already links Compliance › Audit log (`/compliance/audit-log`); there is no page.
- One database user runs the app, migrations and tests; e2e tests TRUNCATE tables between tests.

## Goals / Non-Goals

**Goals:**
- One place that writes audit events, called inside the caller's transaction, so an action and its
  audit event commit or roll back together.
- A per-bank chain that a reader can verify without trusting the app.
- Reuse the existing case history: application steps are audited by the same helper that writes
  `application_events`, so the two never disagree.

**Non-Goals:**
- Replacing `application_events` (the case History tab keeps reading it).
- Database privileges per role (one DB user in this release).
- Verifying the chain on every page view of large logs (it is computed on request).

## Decisions

### 1. Table `audit_events`
Columns: `id uuid`, `tenant_id`, `seq bigint` (1, 2, … per tenant; `UNIQUE (tenant_id, seq)`),
`at timestamptz`, `actor_id uuid NULL` (null = the system), `actor_name text NULL` (the name at
that moment, so a later rename does not rewrite history), `category text CHECK IN ('application',
'user', 'simulator', 'sign_in')`, `action text`, `entity_type text`, `entity_id text`,
`entity_label text` (e.g. `APP-1005`, `Ben Ocampo`, `Credit bureau`), `detail jsonb` (before/after
for changes, the step's detail for application events), `prev_hash text NULL`, `hash text`.
Indexes: `(tenant_id, seq DESC)` for paging; `(tenant_id, category, seq DESC)`.
Alternative considered: a generic `entity jsonb` only. Rejected: the page filters and links by
entity, so the columns are worth having.

### 2. Append-only enforced by the database
A `BEFORE UPDATE OR DELETE` row trigger on `audit_events` raises an error. This is a constraint
(what may never happen), not workflow, consistent with keeping workflow in services and the
database for constraints. TRUNCATE is not blocked: tests reset the database that way, and a
TRUNCATE of the table would also empty the chain, which verify reports as zero events rather than
a broken chain (documented risk).
Alternative: revoking UPDATE/DELETE from the app's database user. Rejected for now: one DB user.

### 3. Hash chain, written in the caller's transaction
`AuditService.record(q, entry)` (new module `packages/base/src/audit/`, exported for the other
modules):
1. `SELECT pg_advisory_xact_lock(hashtext('audit:' || tenant_id))`, serializing writers per bank
   until the caller's transaction ends;
2. reads the bank's last `seq` and `hash`;
3. builds the row with `at = now()` truncated to milliseconds (set in the service so the stored
   value and the hashed value are identical), `seq = last + 1`, `prev_hash = last hash`;
4. `hash = sha256(prev_hash ‖ canonical JSON of the row's content fields)`, keys sorted, money as
   decimal strings (ADR-003);
5. inserts.
`record()` requires a transaction: the one `signature_failed` write that today uses `db.manager` is
wrapped in its own transaction with its audit event. `GET /audit-events/verify` walks the bank's
rows in `seq` order, recomputes each hash, and reports `{ intact, count, brokenAt? }`; a gap in
`seq` also counts as broken.
Alternatives: a hash per row without a chain (cannot detect deletions); computing the hash in SQL
(`pgcrypto`) — rejected to keep the canonical JSON in one place in code.

### 4. One application-event helper
A small `ApplicationEvents` provider in `applications/` replaces the three private `event()`
helpers and the two inserts in `ApplicationsService.create()`: `write(q, application, actorId,
action, detail)` inserts into `application_events` and calls `audit.record()` with category
`application`, the application's reference as `entity_label`, and the same detail. The actor's
name is read once per write (`users.full_name`) for the snapshot.

### 5. Configuration and sign-in events
- `AccessService.invite()`: `user.invited` with the new user's name, email, role and limit.
- `AccessService.update()`: one event per changed field group, computed from the row before and
  after: `user.renamed` / `user.email_changed` (before/after), `user.role_changed`,
  `user.limit_changed` (decimal strings), `user.deactivated` / `user.reactivated`. A PATCH that
  changes nothing writes nothing.
- `login()`: success → `sign_in.succeeded` by the user, in the same transaction as
  `last_sign_in_at`. Wrong password or deactivated account for an existing email →
  `sign_in.refused` with reason `wrong_password` or `inactive`, actor = that user, written in the
  background without waiting: an unknown email writes nothing (no bank to file it under), so
  waiting would make refusals for real accounts slower and reveal which emails exist. A failed
  write is logged; the response stays the same 401 either way.
- Simulator switch: the controller gains `@CurrentUser()`; after `setMode` succeeds it records
  `simulator.mode_changed` with the service name and mode before/after (read from `list()` before
  the switch). The switch itself is in memory; the audit event is in its own transaction.

### 6. API
`GET /audit-events?category=&q=&from=&to=&before=<seq>&limit=` (default and max 50):
`WHERE tenant_id = $me AND seq < $before`, `q` matched case-insensitively against `actor_name`,
`entity_label` and `action`, dates inclusive in the bank's time zone (Asia/Manila), newest first;
the response carries `nextBefore` (the last row's `seq`) when more exist. Field errors with stable
codes (`category_invalid`, `date_invalid`, `cursor_invalid`) per ADR-003. Both endpoints need
`audit.view`. New area `audit-events` in the backoffice `/api/*` proxy allowlist.

### 7. Permission, role and seeded user
Catalog: `audit.view` (area `audit`, level `view`, "View audit log"); area order gains `audit`.
Seed role `complianceAuditor` ("Compliance / audit", id `20000000-…-0006`) with `audit.view`,
`application.view`, `users.view`, `roles.view`, `permissions.view`, `products.view`,
`decisioning.view`, `reports.view`. Seed user Diane Yu (`diane.yu@whitebank.test`, id
`10000000-…-0007`). The tenant administrator role gains `audit.view` (the seed adds missing role
permissions on existing databases). Diane is added to the backoffice sign-in dropdown list.

### 8. Backoffice
`features/audit` (types, api mapping, queries with `useInfiniteQuery` and the cursor, view),
`app/(shell)/compliance/audit-log/page.tsx` + `loading.tsx`, prefetching the first page and the
chain status (ADR-002). Table: When · Who (or "System") · Action (category badge + label from
messages) · Record (application references link to the case only for users with
`application.view`, so Leo sees plain text) · Details (before → after; money via
`usePeso`; disbursement accounts masked like the rest of the app). Filters: search, category
select, from/to dates (the shared shadcn date picker: Popover + Calendar, values kept as
`YYYY-MM-DD`, From capped by To and the reverse); "Load more". Chain chip: "Chain verified · N events" (success) or "Chain
broken at #N" (destructive). No-access message without `audit.view`.

## Risks / Trade-offs
- [Writes per bank are serialized by the advisory lock] → only for the length of each short
  transaction; fine for one bank's staff. A busier tenant would move to a queue or per-category
  chains.
- [Someone with database access can still TRUNCATE or drop the trigger] → the chain cannot stop a
  database owner; it makes edits visible. Anchoring the latest hash outside the database is out of
  scope (proposal).
- [A sign-in now writes] → refused sign-ins for existing accounts add rows; rate limits already cap
  attempts.
- [Detail could leak sensitive values] → never passwords or hashes; disbursement accounts are
  stored as in the case history and masked on the page.
- [Hash depends on canonical JSON] → one function, unit-tested with a fixed vector, used by both
  record and verify.

## Migration Plan
New migration: `audit_events` table, indexes, the refusal trigger and its function. Down drops
them. Seed: `audit.view`, the Compliance / audit role, Diane Yu, and `audit.view` for the tenant
administrator (idempotent). Existing databases: `db:migrate` then `db:seed`. The log starts empty;
earlier case history is not backfilled.

## Open Questions
None: coverage (actions, not reads), access (new compliance role plus the tenant administrator)
and integrity (append-only plus hash chain) were decided with the user on 2026-11-29.

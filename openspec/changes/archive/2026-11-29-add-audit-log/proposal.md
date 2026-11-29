## Why
Compliance cannot answer "who did what, and when" across the system today. Application steps are
recorded per case (`application_events`), but configuration changes (inviting users, changing a
role or an authority limit, deactivating someone, switching a simulated service) and sign-ins
leave no record at all, and nothing protects any record from being changed afterwards. The PRD
makes this standard: an immutable audit log of all user, system and configuration actions,
searchable by compliance, and a tamper-evident trail of applications, decisions, overrides and
configuration. The sidebar already has Compliance › Audit log, but it leads nowhere.

PRD: LND-PLT-004 (immutable audit log of user, system and configuration actions, searchable by
compliance), LND-CMP-010 (tamper-evident trail; data access is out of scope here), the data model's
"Audit event: who, what, when, before and after", and §4.1 roles: Compliance / audit (Diane Yu)
reads the audit log with read-only access, and the tenant administrator also sees Compliance ›
Audit log. Principle P3 (compliance is built in).

## What Changes
- **One audit log per bank**: every action is written as an audit event in the same transaction as
  the action itself (a simulated service switch is held in memory, so its event is written right
  after the switch in its own transaction): who (or the system), what, which record, when, and,
  for configuration, the values before and after. Events are never updated or deleted.
- **What is recorded** (actions, not reads):
  - every application step already in the case history: submitted, decided, information
    requested and received, recommended, approval decisions, sent for e-signature, signed or
    failed, booking requested, booked or failed;
  - user changes: invited, name or email changed, role changed, authority limit changed,
    deactivated or reactivated, with before and after values;
  - simulated service switches (for example the bureau from Working to Outage), before and after;
  - sign-ins: successful, and refused for a known account (wrong password or deactivated).
- **Tamper evidence**: the service only inserts; a database rule refuses any UPDATE or DELETE on
  the audit table; each event carries a sequence number and a hash over its content and the
  previous event's hash, so a change made outside the app breaks the chain. The API verifies the
  chain on request.
- **Compliance › Audit log page**: newest first, searchable (who, record, action) and filtered by
  category and date, with before → after shown for changes, application references linking to the
  case, "Load more" paging, and the chain status ("Chain verified · N events" or where it breaks).
- **Access**: a new permission `audit.view`; a new seeded role **Compliance / audit** with
  `audit.view` and read-only views (applications, users, roles, permissions, products,
  decisioning, reports), and a seeded user **Diane Yu** in it (sign-in dropdown); the tenant
  administrator role gains `audit.view`.
- **Every action stays audited**: an e2e guard lists the API's write endpoints and fails when one has
  no audit event, and AGENTS.md gains an Audit log rule: every new action writes an audit event in
  its transaction, with a test.
- **API**: `GET /audit-events` (filters, cursor paging) and `GET /audit-events/verify`, both
  needing `audit.view`; the `/api/*` proxy allows the `audit-events` area.

Modules: `packages/base` (new `audit` module: table and migration, `AuditService.record()` called
from the applications, booking, referral and access services and the simulated-services
controller; catalog permission, role and seeded user), `apps/backoffice` (Compliance › Audit log
page, `features/audit`, proxy area, sign-in dropdown entry, messages), `apps/api` (e2e tests),
`docs/ERD.md`.

**Out of scope**: logging reads and data access (opening a case or a list; LND-CMP-010's data
access part); refused sign-ins for unknown emails and rate-limited attempts (no bank to file them
under); backfilling application history that happened before this change (the log starts at
deployment; each case's History tab still shows everything); export, retention rules and
alerting; the "simulated" label per event required by LND-IH-008 once live providers exist (every
service is simulated in this release, as the banner says); role editing (there is no role editor
yet); external anchoring of the hash chain (e.g. to WhiteBank's audit service, PRD §5).

## Capabilities

### New Capabilities
- `audit-log`: recording every user, system and configuration action as an append-only,
  hash-chained audit event per bank, and letting compliance search and verify it.

### Modified Capabilities
- (none: the new role, permission and seeded user are configuration owned by the audit-log
  requirements; existing requirements are unchanged)

## Impact
- New table `audit_events` with an UPDATE/DELETE-refusing rule; a new permission, role and seeded
  user (`db:migrate` and `db:seed` on existing databases).
- Every application step, user change, simulator switch and sign-in writes one more row in its
  transaction; writes per bank are serialized briefly to keep the chain in order.
- New endpoints `GET /audit-events`, `GET /audit-events/verify`; proxy allowlist gains
  `audit-events`; AGENTS.md proxy list updated.
- `packages/ui` gains shadcn `popover` and `calendar` (dependencies `react-day-picker` and
  `date-fns`) for the audit log's From / To date pickers; the backoffice gets a shared
  `components/date-picker.tsx`.
- No change to existing responses or behaviour.

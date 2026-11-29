## Why
The Dashboard (`/`) is the first page every user sees after signing in, and it is blank
(`app/(shell)/page.tsx` returns nothing). AGENTS.md (One app, one shell) defines it as each user's
core analytics of their own functions: one page, with widgets filtered by the user's permissions,
the API returning only data that user may see. PRD 5.1 (role-based home), LND-RPT-001 (funnel)
and LND-PLT-004 (audit) supply the numbers.

## What Changes
- **Greeting**: Good morning, afternoon or evening (Manila time) with the user's name and role.
- **Work waiting**: one card per step the user can act on, with the count and a link to the list:
  offers to resend for e-signature (approved offers whose automatic send failed), referrals to
  review, recommendations with an approver,
  cases above your limit and referrals coming up (approvers), bookings with the checker (loan
  operations), approvals within your limit, bookings to request or check,
  failed bookings. Only the steps the user's permissions allow.
- **Origination, last 30 days** (`reports.view`): submitted, approval rate, straight-through rate,
  booked value, in review and declined, with growth against the previous 30 days and a daily chart
  of submitted and booked, linking to Reports › Origination funnel. The funnel API gains a daily
  series for this (`origination-funnel` spec).
- **Demo history**: `pnpm --filter @whitebank/api db:demo-history` adds about forty synthetic
  applications over the last 60 days through the real API (the running one, or one it starts), so
  the chart and growth have data.
- **Audit trail** (`audit.view`): whether the hash chain is intact and how many events it holds,
  linking to the audit log.
- **Users and roles** (`users.view`): active and inactive users and the count per role, linking
  to Users and roles.
- **Simulated services** (`simulators.manage`): each service's mode and whether any simulates a
  failure, linking to Simulated services.
- **Pipeline** (`application.view`): how many applications are in each stage now and how many were
  submitted this month with the amount requested.
- **Submissions trend** (`application.view` without `reports.view`): the same "Applications per
  day" chart, counted from the application list, so officers and operations get a trend.
- **Outage resilience** (`reports.view`): for a month, decisions made while a service was down and
  where they went (to a person, never declined for the outage), cases per service, and booking and
  e-signature failures with how many went through on retry; the funnel API gains this summary.
- **Recent applications** (`application.view`): the five newest, with reference, applicant, amount
  (approved terms when approved) and status, each linking to the case.
- A user with none of these sees a short note instead of an empty page. A widget that fails to load
  shows its own error with Try again; the others still show.

## Capabilities

### New Capabilities
- `dashboard`: the home page's widgets and who sees which.

### Modified Capabilities
None.

## Impact
`packages/base` (`ReportsService`: daily series), `apps/api` (`demo-history.ts`, e2e test),
`packages/ui` (shadcn `chart`, adds `recharts`, re-exported through `chart-primitives`; light-theme
`--card` becomes a soft slate, theme-wide), and `apps/backoffice`: `src/features/dashboard/` (view, widgets, prefetch), `app/(shell)/page.tsx`
(+ `loading.tsx`), `messages/en.json` (`dashboard.*`), tests. It reuses existing, permission-checked
endpoints (`GET /applications/next-steps`, `GET /applications`, `GET /reports/origination-funnel`,
`GET /audit-events/verify`, `GET /audit-events`, `GET /users`, `GET /simulated-services`) and their
query keys, so no database, permission or audit change; the funnel response gains `daily`.

**Out of scope**: charts beyond the origination and submissions trends and the pipeline bar; a "my cases only" view
for officers (the list has no creator, so it needs an API change); reason-code charts (need
decision reasons in the list); configurable widgets, a per-user activity feed,
tenant-admin configuration summaries.

## Context
See proposal.md for why. Today: applications carry `status` (`approved`, `referred`, `declined`,
`recommended`, `signed`, `booking_requested`, `booking_failed`, `booked`), `created_at` (the
submission time; there are no drafts), `amount`, and a product version; booked loans have a
signed agreement (`loan_agreements.disclosure.amount`, the amount lent, which differs from the
request after a counter-offer). `reports.view` exists (approvers, tenant administrator,
Compliance / audit); the sidebar links `/reports/origination-funnel`; no reports module exists.

## Goals / Non-Goals

**Goals:** real counts from the applications table, one query, the bank's time zone, read-only.

**Non-Goals:** drafts, channels, caching or materialized views, other reports.

## Decisions

### 1. A cohort funnel by current status
Applications submitted in the period, grouped by their current status:
- approved = `approved`, `signed`, `booking_requested`, `booking_failed`, `booked` (everything that
  passed approval);
- booked = `booked`;
- declined = `declined` (auto, or by an approver);
- in review = `referred`, `recommended`.
Approved + declined + in review = submitted. Shares: approved / submitted, booked / approved,
rounded to whole percent for display, returned as numbers with one decimal (null when the
denominator is 0). Booked value = Σ `loan_agreements.disclosure->>'amount'` of booked loans, a
decimal string (ADR-003 R5). Alternative: count stage entries from `application_events`. Rejected
for now: status already encodes the furthest stage, and events add nothing for these five stages.

### 2. Module and API
New `packages/base/src/reports/` (`ReportsModule`, `ReportsService`, `ReportsController`),
registered in `apps/api/src/app.module.ts`. `GET /reports/origination-funnel?from&to` with
`@RequirePermission("reports.view")`, scoped to `me.tenantId`. One SQL query with
`count(*) FILTER (WHERE status = ANY(...))` grouped by product, summed in the service for the
totals. Dates: `created_at AT TIME ZONE 'Asia/Manila'` between From and To inclusive. Missing
dates default to To = today (CLOCK) and From = To − 29 days. Validation as in the audit log:
real calendar days (`date_invalid`), From ≤ To (`date_range_invalid` on `from`).
Response: `{ from, to, submitted, approved, booked, declined, inReview, approvalRate,
bookingRate, bookedValue, products: [{ code, name, submitted, approved, approvalRate, booked,
bookedValue }] }`.

### 2a. Approval paths, money and stalls (same query)
- Paths: within approved, auto = `decisions.outcome = 'approved'`, after review = `'referred'`;
  straight-through rate = auto / approved (one decimal; null when nothing approved).
- Money: requested = Σ `applications.amount` of all submitted; approved = Σ approved amount of
  approved applications, where approved amount = the approved recommendation round's amount
  else the request; booked = the booked value; counter-offer reduction = Σ (request − approved
  amount) over approved applications. Decimal strings.
- Stalls: counts by status: `referred` → awaiting_review, `recommended` → awaiting_approval,
  `approved` → not_signed (the automatic send failed), `signed` → not_booked,
  `booking_requested` → booking_requested, `booking_failed` → booking_failed.
- Cases: `GET /reports/origination-funnel/cases?stage&from&to` (`@RequirePermission("reports.view")`,
  plus a service check that the caller holds `application.view`, else 403 `forbidden`; the guard
  passes on any listed key, so both cannot go in the decorator). Same period rules; `stage` must be
  one of the six keys (`stage_invalid`). Rows: id, reference, applicant name, amount (approved
  amount), `since` = the latest history event (when the case reached its current step),
  `daysWaiting` = whole days from `since` to now; longest waiting first, at most 100.

### 2b. Shared calendar-day check
The audit log's private `isCalendarDay` moves to `packages/base/src/common/calendar-day.ts` (with
`daysBefore`), imported by both services; the audit log's behaviour is unchanged.

### 3. Backoffice
`features/reports` (types, API mapping, `funnelQuery(from, to)`, `data.ts`), page
`app/(shell)/reports/origination-funnel/page.tsx` + `loading.tsx` prefetching the default period
(ADR-002). Layout after the prototype: header with the shared `DatePicker` From / To; three
counters (Submitted; Approved with "x% of submitted"; Booked with "x% of approved · ₱ lent");
a funnel card with bars sized to Submitted (CSS widths, semantic colours, the count on each); an
outcomes card (Approved, Declined, In review); an approval-paths card (auto vs after review,
straight-through rate); a money card (requested → approved → booked bars, counter-offer
reduction); a "Where cases stall" card with the six steps and counts, each a button opening a
side Sheet with that step's cases (fetched on open; references link to the case; without
`application.view` the steps are counts only); the by-product table (shadcn Table); an info note
about Started and channels. Proxy allowlist gains `reports`; `AGENTS.md` lists it.

## Risks / Trade-offs
- [Cohort view] → an application submitted before the period but booked inside it is not
  counted; the page says counts follow the submission day.
- [Small numbers in the demo] → percentages of 1–3 cases look coarse; they are exact.

## Migration Plan
None: no schema or seed change.

## Open Questions
None. Started and channels were decided out of scope with the user on 2026-11-29.

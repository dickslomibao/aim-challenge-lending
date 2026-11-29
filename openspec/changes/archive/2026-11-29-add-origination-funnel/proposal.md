## Why
Reports › Origination funnel is in the sidebar but leads nowhere. Credit and compliance staff
cannot see how many applications come in, how many are approved, declined or still in review,
and how many end up booked, or where cases stall. The PRD asks for an origination funnel
(LND-RPT-001: "by channel and product: started, submitted, approved, declined, booked"), and the
prototype shows it as counters, a funnel and a by-product table for the last 30 days.

PRD: LND-RPT-001, §4.1 (approvers, the tenant administrator and Compliance / audit hold
`reports.view`). Prototype: Reports › Origination funnel.

## What Changes
- **Funnel from real data**: for applications submitted in a period, by where they are now:
  Submitted → Approved (auto-approved or approved by an approver, including those since signed
  or booked) → Booked, plus the other outcomes Declined and Still in review (referred or awaiting
  approval). Each stage shows its count and its share of the stage before (approved % of
  submitted, booked % of approved); Booked also shows the booked value (the amounts lent).
- **Two paths to approval**: approved split into auto-approved (straight through) and approved by an
  approver after review, with the straight-through rate (the PRD's first success metric).
- **Money funnel**: requested ₱ (all submitted) → approved ₱ (approved terms) → booked ₱ (lent),
  with how much counter-offers reduced the approved amounts.
- **Where cases stall**: counts of open cases by the step they wait on (awaiting review, awaiting
  approval, approved but not signed, signed but not booked, booking requested, booking failed);
  clicking a step lists its applications (reference, applicant, amount, days waiting) linking to
  the case. The list needs `application.view` as well, since it names applicants.
- **By product**: one row per product with submitted, approved, approval rate, booked and booked
  value (one row today: Personal loan).
- **Period**: From / To dates, defaulting to the last 30 days, counted on the submission day in
  the bank's time zone.
- **What our data cannot show yet**: "Started" (there are no drafts; an application exists once
  submitted) and the channel split (every application is entered by staff). The page says so.
- **API**: `GET /reports/origination-funnel?from=&to=` (`reports.view`) and
  `GET /reports/origination-funnel/cases?stage=&from=&to=` (`reports.view` and `application.view`),
  the caller's bank only;
  the `/api/*` proxy allows the `reports` area.
- **Page**: Reports › Origination funnel with the period pickers, the counters, the funnel and money
  bars, the approval paths, the outcome split, the stalled steps with their case lists, and the
  by-product table.

Modules: `packages/base` (new `reports` module: service, controller), `apps/backoffice`
(`features/reports`, page `app/(shell)/reports/origination-funnel/`, proxy area, messages),
`apps/api` (e2e tests), `AGENTS.md` (proxy allowlist). The calendar-day check moves from the audit
service to `packages/base/src/common/calendar-day.ts`, shared by both.

**Out of scope**: the Started stage and channel split (need drafts and intake channels:
LND-INT-*); decline reasons and referral triggers, time between stages, risk grades and trends
(possible additions); turnaround and SLA, decision mix, portfolio and other reports (LND-RPT-002 to 007);
export and scheduled reports; charts beyond simple bars.

## Capabilities

### New Capabilities
- `origination-funnel`: the funnel report of applications by stage and product for a period.

### Modified Capabilities
- (none)

## Impact
- New read-only endpoint and page; no table, no migration, no seed. Reads are not audited
  (AGENTS.md › Audit log), and the audit coverage guard lists write routes only.
- Proxy allowlist gains `reports`.

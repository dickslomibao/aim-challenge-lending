## Why
A booked loan has a loan account number and a disbursement reference, but nobody can see its
repayment schedule: when the borrower pays, how much of each payment is principal or interest,
or that the payments add up to what the borrower signed. The challenge mechanics (5a–5b, taken
from the earlier F1/F2 readiness notes; the PDF wording is to be confirmed) ask for a schedule
whose amounts reconcile to principal plus interest. The PRD puts repayment schedule calculation
out of scope for lending ("owned by WhiteBank core") and says lending never copies schedules as a
system of record: after booking, staff views read live from core (principle P2, data ownership
rule, §9.3 "Core banking: calculation … Repayment schedule"). So the app reads the schedule from
core when it is shown, checks it against the signed terms, and stores nothing.

PRD: scope (repayment schedule calculation owned by core), principle P2 ("Lending never
calculates repayment schedules … After booking, borrower and staff views of the loan read live
from the core"), data ownership rule, §9.3 core calculation interface, LND-BKG-002 (loan account
in core), LND-SS-002 and LND-CMP-002 (the disclosure the borrower signed), F1 step 6 and F2 step
10. Mechanics 5a–5b. The prototype describes the Personal loan as "Add-on, equal instalments" and
says "balances and schedules are read live from core".

## What Changes
- **Schedule from core, read live**: the `CoreLoanBooking` port gains `getSchedule(accountNumber)`,
  and opening the account now tells core the booking day. The simulated core calculates the
  add-on schedule from the terms it booked, the way a real core would answer: one instalment per
  month with its number, due date, payment, principal, interest and the principal balance left.
  It honours the same Working / Outage / Timeout switch as booking.
- **Reconciled with the signed terms**: every payment equals the signed monthly payment; the
  payments add up to the signed total repayable, the principal to the loan amount and the
  interest to the signed total interest. Rounding goes into the last instalment's principal and
  interest, never its payment (Joel: 36 × ₱5,253.33 = ₱189,119.88 = ₱120,000.00 + ₱69,119.88). Due
  dates fall on the booking day of each following month (that month's last day when the day
  does not exist). Lending checks the totals each time and says whether they reconcile.
- **The simulated core remembers its loans**: it keeps accounts in memory, so at start-up it
  reloads the loans already booked in it (account number, signed terms, booking day), as a real
  core would still know them. Schedules survive an API restart, and loans booked before this
  change get one too.
- **API**: `GET /applications/:id/schedule` (`application.view`) asks core and returns the
  instalments, the totals, whether they reconcile and when they were read; 409 `not_booked` before
  booking; 503 `core_unavailable` when core does not answer.
- **Case page**: a booked application gets a fourth tab, "Repayment schedule", that loads the
  schedule when opened: the source line, the reconciliation line, the instalments with a totals
  row, and a "Core banking is unavailable" message with Try again when core is down.

Modules: `packages/contracts` (port), `apps/api` (simulated core calculates the schedule and
reloads booked loans at start-up),
`packages/base` (`getSchedule` route and service, reconciliation check, booking day passed to
core), `apps/backoffice` (Repayment schedule tab, query, types, messages), `docs/ERD.md` (a note:
no lending table, read from core).

**Out of scope**: repayments, balances after payments, overdue status and penalties (core
servicing); moving due dates off weekends and holidays (holiday calendars, LND-PLT-005); early
settlement and restructuring; amortizing (declining-balance) products; getting the offer's
monthly payment from core's calculation API instead of lending's formula (P2 asks for it; a
separate change); caching the schedule.

## Capabilities

### New Capabilities
- `repayment-schedule`: the repayment schedule of a booked loan, read live from core, reconciled
  with the signed terms and shown on the case.

### Modified Capabilities
- `loan-applications`: "Application pages" — the application page gains a Repayment schedule
  tab once the loan is booked (today it has exactly Summary, Decision details and History).

## Impact
- No new table and no stored state: lending keeps no copy of the schedule (PRD data ownership
  rule), so nothing new to audit. The new endpoint is a read (GET), outside the audit coverage
  guard's write routes.
- The `CoreLoanBooking` port gains `getSchedule`, and `OpenLoanAccountRequest` gains the booking
  day; the simulator and its tests change with it.
- One more core call each time someone opens the Repayment schedule tab.

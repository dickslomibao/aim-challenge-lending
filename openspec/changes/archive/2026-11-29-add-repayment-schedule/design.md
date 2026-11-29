## Context
See proposal.md for why. Today:
- `BookingService.release()` calls `core.openLoanAccount()` (port `CoreLoanBooking`,
  `packages/contracts/src/core-banking.ts`), saves `bookings.core_account_number`, then
  `core.disburse()`. A retry reuses the booking id as the idempotency key; the simulator
  (`apps/api/src/adapters/simulated-core-booking.ts`) returns the first result for a known key and
  keeps the opened accounts (with their terms) in memory.
- The signed disclosure (`disclosure.ts`) defines `totalRepayable = monthlyPayment × tenor` and
  `totalInterest = totalRepayable − amount`, `monthlyPayment` rounded half-up to centavos
  (`addOnMonthlyPayment`). Joel: ₱5,253.33 × 36 = ₱189,119.88.
- `BookingService` has no clock; `ApplicationsService` uses `CLOCK` (Asia/Manila; tests fix it to
  2026-11-28).
- The PRD keeps schedules in core and has lending read them live (P2, data ownership rule).

## Goals / Non-Goals

**Goals:**
- The schedule is core's: lending asks for it when shown, checks it, and stores nothing.
- Payments never differ from the signed monthly payment.
- A core outage shows a clear message instead of breaking the case page.

**Non-Goals:**
- Servicing, business-day adjustment, amortizing products, caching.
- Getting the offer's figures from core's calculation API (separate change).

## Decisions

### 1. The port
`OpenLoanAccountRequest` gains `valueDate` (the booking day, `YYYY-MM-DD`, from the bank's clock).
`CoreLoanBooking` gains `getSchedule(accountNumber): Promise<Instalment[] | null>` (null for an
account core does not know), where `Instalment = { number, dueDate, payment, principal, interest,
balance }`, money as decimal strings (ADR-003 R5). It throws `CoreUnavailableError` like the other
calls. Alternative: return the schedule from `openLoanAccount` and store it. Rejected: the PRD
forbids keeping schedules in lending as a system of record.

### 2. The simulated core calculates it
`buildAddOnSchedule(terms, valueDate)` in `apps/api/src/adapters/repayment-schedule.ts`, pure and
unit-tested:
- payment = the booked `monthlyPayment` for every instalment;
- principal = `amount / tenor` rounded half-up to centavos, interest = payment − principal, for
  instalments 1 to n−1;
- the last instalment takes the remaining principal and interest = payment − that principal, so
  principal adds up to the amount and interest to `payment × n − amount`;
- balance = amount − principal paid so far (₱0.00 after the last);
- due date i = valueDate + i months, clamped to the month's last day.
The simulator keeps `valueDate` with the account it opened (first call wins for a key, so a retry
keeps the first booking day) and computes the schedule on each `getSchedule()`, under the same
Working / Outage / Timeout mode as booking. Alternative: put the rounding into the last payment
(₱5,253.45). Rejected: the borrower signed ₱5,253.33 a month and ₱189,119.88 in total.

### 3. Reading it: a separate endpoint
`GET /applications/:id/schedule` (`application.view`), handled by `BookingService.schedule()`:
loads the case (404 for another bank's or an unknown id), requires the application to be booked
(status `booked`, with its core account; else 409 `not_booked`, also for a failed booking whose account
core already opened), calls `core.getSchedule()` with the core timeout (503 `core_unavailable`
on `CoreUnavailableError` or a timeout; null also counts as unavailable), reconciles it against the
signed disclosure and returns `{ accountNumber, readAt, instalments, totals: { payment, principal,
interest }, reconciled }`. A separate endpoint keeps the detail page fast and working when core is
down; the tab asks only when opened. A GET changes nothing, so no audit event and no entry in the
audit coverage guard (which lists write routes).

### 4. The reconciliation check
`reconcile(schedule, disclosure)` in `packages/base/src/applications/schedule.ts`, pure and
unit-tested: count = tenor; numbers 1..n with increasing due dates; every payment = the signed
monthly payment and = principal + interest; Σ payment = total repayable; Σ principal = amount;
Σ interest = total interest. A mismatch is shown, not hidden: the response carries
`reconciled: false` with the schedule as core sent it.

### 5. Booking day
`release()` passes `valueDate: clock.today()` (inject `CLOCK` into `BookingService`). Nothing else
in booking changes.

### 6. Backoffice
A fourth tab on the application page, "Repayment schedule", shown when the case is booked
(`status === "booked"`). It uses `useQuery` on `/api/applications/:id/schedule`, enabled only while
the tab is open (no prefetch, so the page never waits for core). Content as in the mockup:
source line (core account, read time), reconciliation line (success or destructive), the table
(No., Due date, Payment, Principal, Interest, Balance left) with a sticky totals row and the
rounding instalment marked, money via `usePesoCents` (always two
decimals, so the rows visibly add up), dates in Manila time; on 503, a warning with Try
again (`refetch`). The query does not retry `core_unavailable` on its own.

## Risks / Trade-offs
- [Mechanics 5a–5b wording not confirmed] → the rule implemented is the common one (instalments
  reconcile to principal plus interest of the signed terms); adjust if the PDF says otherwise.
- [The simulator keeps accounts in memory] → at start-up `SimulatedCoreRestore`
  (`apps/api/src/adapters/simulated-core-restore.ts`) reloads every loan booked in it (core
  account number, signed terms, booking day from `bookings`), as a real core would still know
  them; this also covers loans booked before this change. New account numbers continue after the
  highest restored one. Only simulator set-up reads these rows; lending reads schedules through
  the port. The reloaded booking day is the day the loan was booked: for a booking that failed
  and was retried on a later day, core first opened the account on the earlier day, so after a
  restart its due dates can move by those days. Acceptable for a simulator; a real core keeps the
  day it opened the account.
- [Offer figures still come from lending's formula] → the simulator uses the same add-on formula,
  and the reconciliation check would show any drift; moving the offer to core's calculation API is
  a separate change.
- [Due dates may fall on weekends or holidays] → out of scope (LND-PLT-005).

## Migration Plan
No migration and no seed change: nothing is stored. Deploy the API and backoffice together.

## Open Questions
None blocking. To confirm with the challenge PDF: the exact wording of mechanics 5a–5b.

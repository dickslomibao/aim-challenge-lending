# ADR-005: State transitions and duplicate protection

Status: Accepted (2026-11-30). Records the decisions implemented in `add-loan-application`,
`add-referral-review` and `add-repayment-schedule` (2026-11-29).

## Context
Loan Operations and Finance won't accept a loan booked twice (mechanics 5c, Engineering
Standards 4 and 5). Staff double-click, retry after errors and work the same queues at the same
time. Booking crosses a system boundary: lending writes to PostgreSQL and core banking opens the
account and disburses, and core can fail or time out *after* it acted. The case status, decision
record, loan account, schedule and disbursement record must agree (5d).

## Decision
- R1: Each state change is one transaction holding a **conditional update**
  (`UPDATE … WHERE id = $1 AND status = ANY($expected)`), the rows it creates, the case history
  event and the audit event (`ApplicationEvents.write`). If no row matched, someone else got there
  first: the request gets 409 and nothing is written. Referral steps that read before writing also
  lock the case row (`SELECT … FOR UPDATE`).
- R2: **Submitting an application is idempotent.** The UI sends a submit key, and
  `UNIQUE (created_by, submit_key)` makes a repeat return the original application and decision.
  The same key with different data is 409 `submit_key_reused`.
- R3: **One booking per application.** `bookings.application_id` is `UNIQUE`, and requesting a
  booking is a conditional transition from `signed`.
- R4: **The booking's id is the idempotency key** on every core call (`openLoanAccount`,
  `disburse`). Core must return the first result for a repeated key, and the simulator does
  (`simulated-core-booking.ts`).
- R5: Release runs in steps that are each safe to repeat. If the booking has no account number
  yet, open the account with the key and save the number. Then disburse with the key. Then one
  transaction marks the booking and the case `booked` (conditional on `status <> 'booked'`).
  Calling core is never inside a database transaction.
- R6: If core is unavailable or times out, the booking and the case move to `booking_failed`,
  keeping the same key and recording the failed step. A checker releases again, and R4 means the
  retry finds the existing account or disbursement instead of creating a second one. If a
  concurrent release finished first, the failure is not recorded.
- R7: The database backs the rules: `UNIQUE` on submit key, booking per application and decision
  per application, and `CHECK` that a booked row has an account number, a disbursement reference
  and a time.

## Alternatives considered
- **A version column (optimistic locking).** Equivalent safety, but every table and request would
  carry a version. The status already is the version for a workflow whose states only move
  forward.
- **A state-machine library.** Clearer diagrams, but another dependency. The transitions are few,
  and each is visible as one conditional `UPDATE`.
- **A distributed transaction or two-phase commit with core.** Core banking systems rarely offer
  it, and it couples lending's availability to core's.
- **Outbox plus a background worker or saga.** Retries happen automatically and survive restarts,
  but it needs a job runner and monitoring. For the MVP, a checker retries visibly, which also
  keeps a human in the loop for money movement.
- **Deduplicating on core's side by application id.** It works only if core supports it, and it
  ties core to lending's ids. A dedicated booking id keeps the key under lending's control.

## Consequences
Easier: a double click, a retry or two people on one case can't create a second application,
booking, account or disbursement, and every outcome is explained in the case history. This is
tested in `apps/api/test/booking.e2e-spec.ts` (duplicate release, timeout then retry, maker-checker)
and `apps/api/test/applications.e2e-spec.ts` (submit key). Harder: retries are manual. A
`booking_failed` case waits in Closing › Exceptions until someone releases it.

## Known limitations
- The guarantee depends on core honouring the idempotency key. A real core must be verified to
  do so, including how long it remembers keys.
- PostgreSQL runs at the default `READ COMMITTED` level. Correctness relies on conditional updates
  and unique constraints, not on serialisable transactions.
- Between "core opened the account" and "lending saved the number" there is a window. A crash
  there leaves the booking without an account number, and the retry re-sends the key, which core
  answers with the same account (R4).

## Revisit when
- Volume makes manual retries impractical: add an outbox and a worker that retries with backoff
  and alerts on cases stuck in `booking_failed`.
- Lending runs as several instances against a real core: confirm the key's lifetime and scope in
  core, and add reconciliation that compares lending's booked cases with core's accounts.

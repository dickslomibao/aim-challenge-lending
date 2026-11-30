# ADR-006: Interest, rounding and schedule ownership

Status: Accepted (2026-11-30). Records the decisions implemented in `add-loan-application` and
`add-repayment-schedule` (2026-11-29). Builds on ADR-003 R5 (money representation).

## Context
Principal, interest and schedule amounts must be exact, the schedule must reconcile to principal
plus interest, and the rounding rule must be documented (mechanics 5b, Engineering Standard 2).
The prototype prices the Personal loan as "add-on, equal instalments" with a monthly rate per risk
grade. In a bank, the loan account and its schedule belong to core banking, not to the origination
system. What the borrower signs is what must be booked.

## Decision
- R1: **Add-on interest.** Total interest = principal × monthly rate × months. Monthly payment =
  (principal + total interest) ÷ months, **rounded half-up to centavos**
  (`addOnMonthlyPayment` in `packages/base/src/decisioning/scorecard.ts`).
- R2: **The signed figures are the reference.** The disclosure stores the amount, tenor, rate,
  monthly payment, total repayable (= monthly payment × months) and total interest (= total
  repayable − amount) as decimal strings, and the borrower signs those. Booking sends exactly
  these terms to core.
- R3: **Schedule rounding.** Every instalment's payment equals the signed monthly payment.
  Principal per instalment = amount ÷ months, rounded half-up. Interest = payment − principal.
  **The last instalment absorbs all rounding** in its principal and interest, never in its
  payment. So Σ principal = amount, Σ payment = total repayable and Σ interest = total interest.
- R4: **Core owns the schedule.** Lending never stores it: `GET /applications/:id/schedule`
  reads it live from core through `CoreLoanBooking.getSchedule`. The simulated core builds it with
  R3 (`apps/api/src/adapters/repayment-schedule.ts`).
- R5: **Lending checks what it reads.** On each read it validates the shape (money as
  two-decimal strings, ISO dates) and **reconciles** the schedule against the signed terms:
  one instalment per month, numbered 1..n, with increasing due dates, payment = signed payment =
  principal + interest, and the three totals equal to R2. A schedule that doesn't add up is shown
  and flagged, never silently corrected.
- R6: Due dates fall on the booking day of each following month, or that month's last day when the
  day doesn't exist (booked on the 31st, due on 28 or 29 February).
- R7: All arithmetic uses `decimal.js`, and all storage uses `numeric(15,2)` (rates
  `numeric(5,2)`). No JavaScript `number` ever holds money (ADR-003 R5).

## Worked example (F2)
₱120,000 over 36 months at 1.60% a month: total interest 120,000 × 0.016 × 36 = ₱69,120.00, and
the payment is (120,000 + 69,120) ÷ 36 = 5,253.333… → **₱5,253.33**. Total repayable is
5,253.33 × 36 = **₱189,119.88**, so total interest is **₱69,119.88**: the half-up rounding of the
payment is what the borrower signs. Instalments 1–35 are ₱3,333.33 principal + ₱1,920.00
interest. Instalment 36 is **₱3,333.45** principal + **₱1,919.88** interest. The totals are
₱120,000.00 principal and ₱69,119.88 interest. Covered in `repayment-schedule.spec.ts` and
`apps/api/test/schedule.e2e-spec.ts`.

## Alternatives considered
- **Amortising (declining-balance) interest.** The usual method for many loan products and fairer
  to early repayers, but the prototype specifies add-on, and amortising needs a per-period interest
  calculation whose rounding is harder to explain in a demo.
- **Spreading the rounding across instalments, or into the last payment.** Equal payments are
  what the borrower signed and what a salary deduction expects. Changing the last payment would
  break that.
- **Integer centavos (`bigint`) instead of decimals.** Equally exact. Decimals were chosen because
  PostgreSQL `numeric`, `decimal.js` and decimal strings in JSON keep one representation end to end
  without unit conversion at every boundary.
- **Storing a copy of the schedule in lending.** Faster reads and available when core is down, but
  two copies can drift (rate changes, payments, restructures), and a stale copy is worse than an
  honest "core unavailable".

## Consequences
Easier: one rounding rule, documented in one place and tested against the PRD's numbers. The
schedule the bank services from is the one staff see. Reconciliation catches a core that books
different terms. Harder: the schedule tab depends on core's availability (it shows "core banking
unavailable" and a retry). Total interest differs from the pure add-on formula by the payment's
rounding (₱0.12 in the example). That's accepted, because the signed total is the contract.

## Revisit when
- A product needs amortising interest, fees or insurance: add a pricing method per product version
  and keep R2–R5.
- BSP disclosure rules or a real core prescribe a different rounding rule (e.g. half-even, or
  rounding into the first instalment): change R1 and R3 in core's calculation and keep the
  reconciliation (R5).
- Schedules are needed when core is down (e.g. for collections): cache with an "as of" time
  rather than storing a copy of record.

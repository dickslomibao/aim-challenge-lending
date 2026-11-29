# Tasks

## 1. Contracts
- [x] 1.1 Port (design 1): `OpenLoanAccountRequest.valueDate`; `CoreLoanBooking.getSchedule(accountNumber)`; `Instalment` type exported from `packages/contracts`. Verify: contracts build; every implementation type-checks.

## 2. Simulated core
- [x] 2.1 `buildAddOnSchedule()` and the simulator (design 2): keeps `valueDate` with the account (first call wins), computes the schedule on `getSchedule()`, honours the booking mode, null for an unknown account. Verify: unit tests "F1 schedule" (24 × ₱6,250.00 + ₱1,800.00, first due 2026-12-28, last 2028-11-28, balance ₱0.00), "F2 rounding in the last instalment" (35 × ₱3,333.33 + ₱1,920.00, then ₱3,333.45 + ₱1,919.88), "Booked on the 31st" (28 Feb, 31 Mar, 30 Apr 2027), a repeated key keeps the first booking day, outage mode throws `CoreUnavailableError`. Start-up reload of booked loans (`SimulatedCoreRestore`): e2e "After an API restart the simulated core still knows loans booked earlier, under the same account".

## 3. API
- [x] 3.1 `reconcile()` (design 4). Verify: unit tests for Maria and Joel (reconciles) and each mismatch (count, one payment, principal total, interest total, payment ≠ principal + interest).
- [x] 3.2 `BookingService`: `CLOCK` injected, `valueDate` passed on `openLoanAccount` (design 5); `schedule()` and `GET /applications/:id/schedule` with `application.view` (design 3). Verify: e2e "F1 schedule" through the API, "F2 rounding in the last instalment" (Joel booked), "Before and after booking" (409 `not_booked`, then 24 and reconciled), "Core unavailable" (503 `core_unavailable`, then 24 again), "Core timeout then retry" (one schedule, due from the first booking day), "A schedule that does not add up is flagged" (simulator returns a wrong schedule in the test: `reconciled` false), 403 without `application.view`, 404 for another id; existing booking e2e and the audit coverage guard still green.

## 4. Backoffice
- [x] 4.1 Types, API mapping, `scheduleQuery`, messages; mock schedule for Maria. Verify: mapping unit test.
- [x] 4.2 Repayment schedule tab (design 6), MODIFIED "Application pages". Verify: component tests "Lara opens the schedule" (24 rows of ₱8,050.00, totals and "reconciles"), "No tab before booking", "Core unavailable on the page" (message, Try again loads it), Joel's last row marked as rounding, the not-reconciling warning, and that the schedule is requested only when the tab opens.

## 5. Verification and docs
- [x] 5.1 `docs/ERD.md` (schedules are read from core, no lending table); AGENTS.md "Where to edit" note on the core port if needed; the Applications ERD artifact and the F1/F2 plan. Verify: text matches the code.
- [x] 5.2 Full checks: `pnpm lint`, backoffice `tsc --noEmit`, `pnpm test`, `pnpm test:e2e`, `openspec validate add-repayment-schedule`; live run on 3996 against the test DB: F1 and F2 booked, both schedules reconcile (₱193,200.00 and ₱189,119.88), core outage gives 503 then recovers. Verify: all green.

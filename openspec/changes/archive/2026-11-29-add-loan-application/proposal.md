## Why
F1 and F2 start with a loan officer capturing an application and the system deciding it
(challenge mechanics 2a–2c and 3a–3d): amounts and tenors outside the product limits and
incomplete applications are rejected, the application survives a refresh, and every decision is
stored with its inputs, rule set version and outcome so it can be reproduced. Rule set v1 and the
bureau, KYC/AML and core customer simulators already exist (change add-decisioning-config); this
change runs them. It also delivers the bureau-outage part of the failure case (mechanics 6a): an
unavailable service sends the case to manual review instead of declining it. After approval, F1
continues to cash: the borrower reviews the disclosure, accepts and e-signs, loan operations
books with maker-checker, core opens the account and the money is disbursed (F1 steps 4–6),
with the core-timeout half of the failure case (idempotent retry).
PRD: F1 steps 1–6 (Maria Santos, ₱150,000), F2 steps 1–2 (Joel Reyes, ₱200,000), LND-INT-005
(staff-assisted intake), LND-INT-006 (consent), LND-DEC-005,
LND-DEC-006, LND-DEC-007, LND-SS-002 (disclosure before signing), LND-DOC-005 (e-signature with
audit certificate), LND-BKG-001 to LND-BKG-005. Artifact "What F1 and F2 need", items 07, 08, 10
and 11.

## What Changes
- **Seeded applicants**: Maria Santos, Joel Reyes and Rosa Villanueva (synthetic) with name,
  date of birth and employer, using the fixed IDs the simulators already use.
- **New application** (`/applications/new`): the loan officer picks a seeded applicant, the
  Personal loan, amount, tenor, purpose and declared monthly income, ticks the three consents,
  confirms, and submits. The API validates everything against the published product version
  (amount and tenor limits, required fields, consents). Each form carries a submit key, so a
  repeated submit (double click, retry after a dropped response) returns the same application
  instead of creating a second one.
- **Automated decision on submit**: the API reads the bureau, KYC/AML and core customer
  simulators (each with a deadline), runs rule set v1 in order (knockouts, score, band, referral
  rules), and stores a decision record: every input it used, the rule set version, each rule's
  result, the score lines, score, grade, outcome, reason codes and, when approved, the offered
  rate and monthly repayment. Outcomes: **approved** (auto-approve), **referred** (to a loan
  officer, with its triggers) or **declined**. Maria is approved (746, A), Joel is referred (610,
  C; grey zone and thin file), Rosa is declined (sanctions).
- **Failure case (part)**: if the bureau, KYC/AML or core customer service is down or times out,
  the application is referred for manual review with `REF_BUREAU_UNAVAILABLE`,
  `REF_KYC_UNAVAILABLE` or `REF_CORE_UNAVAILABLE`, never declined.
- **Applications list and detail** (`/applications`, `/applications/:id`): status, applicant,
  amount and tenor; the detail shows the application, the decision (outcome, score, grade, reason
  codes with staff wording, rule results, inputs used, rule set version) and an activity history
  (who did what and when).
- **Reproducible**: re-running the stored inputs against the stored rule set version gives the
  same outcome, score and reason codes (tested).
- **Disclosure, acceptance and e-signature (F1 step 4)**: an approved application shows a
  disclosure (amount, tenor, rate, monthly repayment, total repayable, total interest). The loan
  officer sends it for e-signature through a new simulated e-signature port; when signed, the
  application becomes **signed** and the agreement (exact terms, hash, envelope, certificate,
  time) is stored. If the service is down the application stays approved and can be sent again.
- **Booking with maker-checker (F1 step 5)**: loan operations (Marco) checks the pre-booking
  checklist and requests booking to the borrower's disbursement account (**booking requested**);
  the supervisor (Lara), never the same person, releases it.
- **Loan account and disbursement (F1 step 6)**: on release the API opens the loan account in
  core through a new simulated core loan booking port, stores the account number, disburses the
  amount and marks the application **booked**.
- **Closing and booking work lists**: loan operations gets its own area. Booking lists signed
  and booking-requested cases with the next action; Disbursements lists disbursed loans with the
  loan account and reference; Booking exceptions lists failed bookings with the reason. Rows open
  the application, where the action is taken. `GET /applications` gains a `status` filter.
- **Failure case (core timeout)**: every core call carries the booking's idempotency key. If core
  is down or times out, the application becomes **booking failed** with the reason shown, and
  a retry returns the account core already opened instead of a second one.
- **API**: `GET /applicants`, `POST /applications`, `GET /applications`, `GET /applications/:id`,
  `POST /applications/:id/signature` (`application.create`), `POST /applications/:id/booking`
  (`booking.create`), `POST /applications/:id/booking/release` (`booking.check`). Creating needs `application.create` (loan officer); reading needs a new `application.view`
  permission (loan officer, approver, loan operations, loan operations supervisor), and the
  loan officer also gets `products.view` so the form can show and check the product's limits. The
  `/api/*` proxy forwards `applicants` and `applications`.

Modules: `packages/contracts` (e-signature and core loan booking ports), `apps/api/src/adapters`
(their simulators), `packages/base` (new `applicants` and `applications` modules, decision engine over the
seeded rule set, migration, seed, `application.view` permission, the deadline helper moved from
products to a shared place in the package), `apps/api` (module wiring, e2e tests),
`apps/backoffice` (routes, `features/applications`, navigation, messages, proxy allowlist),
`docs/ERD.md`.

**Out of scope** (later changes): referral review, recommendation, override and approval within
authority limits (item 09); a repayment schedule (owned by core); document generation from
templates and a document repository; split or third-party disbursement; a reconciliation report
(failed bookings are listed under Booking exceptions with a retry on the application, but there is no reconciliation report); saving drafts; work queues; editing or withdrawing an
application; new-customer intake (applicants are seeded); document upload and OCR; fraud
checks; an indicative repayment before submit; duplicate application detection by applicant and
product (LND-INT-007: it would block re-running the seeded demo flows until closing exists).

## Capabilities
### New Capabilities
- `loan-applications`: capturing an application for a seeded applicant against a product,
  validating it, deciding it automatically with a reproducible decision record, and viewing
  applications with their decision and activity history.

### Modified Capabilities
- `decisioning-config`: Configuration › Simulated services also lists the e-signature and core
  banking loan booking simulators.
- `loan-products`: the loan officer now holds `products.view` (the New application form reads
  the product's limits), so the Products API scenario that refused the loan officer now uses
  loan operations. `application.view` itself is specified in `loan-applications`.

## Impact
- New tables: `applicants`, `applications`, `decisions`, `application_events`, then
  `loan_agreements` and `bookings` in a second migration that also widens the status and event
  checks; seed adds the three applicants (idempotent).
- New ports in `packages/contracts`: `ESignature` and `CoreLoanBooking`, with simulators
  (`SIMULATED_ESIGN_MODE`, `SIMULATED_CORE_BOOKING_MODE`) on Configuration › Simulated services;
  new env `ESIGN_TIMEOUT_MS` (default 3000); booking uses the existing `CORE_TIMEOUT_MS`.
- New endpoints under `applicants` and `applications`; new env `DECISION_SERVICE_TIMEOUT_MS`
  (default 3000).
- Existing roles gain one permission; the access e2e permission list changes.

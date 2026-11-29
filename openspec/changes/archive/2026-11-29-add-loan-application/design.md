# Design

## Context
- Rule set v1 is stored per bank (`rule_sets`, `policy_rules`, `scorecard_factors`, `score_bands`,
  `risk_grades`, `reason_codes`) and the scorecard maths exists as pure functions in
  `packages/base/src/decisioning/scorecard.ts` (`scoreApplicant`, `addOnMonthlyPayment`,
  `debtToIncomePercent`, `fullYearsBetween`, `gradeFor`, `bandFor`). Nothing runs them yet.
- The bureau, KYC/AML and core customer ports (`CREDIT_BUREAU`, `KYC_AML_CHECK`,
  `CORE_CUSTOMER_PROFILE`) are bound to simulators that can be put in outage or timeout. A
  timeout never answers, so the caller sets the deadline. `withDeadline` and `readCoreTimeoutMs`
  already exist in `products.service.ts` for the core catalogue.
- The product version holds amount and tenor limits, rates per grade and the auto-approve limit.
- `APPLICANT_SEED` fixes the applicant IDs; there is no applicants table yet.
- Permissions: the loan officer already has `application.create`; nobody has a read permission
  for applications.

## Goals / Non-Goals
**Goals:**
- One request decides an application synchronously, so the officer sees the outcome at once.
- The decision is a pure function of stored inputs and a rule set version, so it can be replayed.
- Simulator failures never cause a decline and never leave a half-written application.

**Non-Goals:**
- A general rule interpreter: rules are evaluated by their seeded `kind` with their stored
  parameters (the seven kinds of v1). A new kind needs code, as a new permission key does.
- Asynchronous checks, queues or retries of the external calls.
- Showing borrower wording anywhere (no borrower channel in this release).

## Decisions

### 1. Decision engine: pure `decide(inputs, ruleSet)` in `packages/base/src/decisioning/`
`decide` takes the gathered inputs and a loaded rule set and returns rule results, score lines,
score, grade, band, outcome, reason codes and, when approved, the rate and repayment. It does no
I/O, so the same function serves the submit path, the replay test and unit tests of rule order
and edge cases. A `RuleSetLoader` reads the published rule set (with product rates and the
auto-approve limit for the product version) from the database.
*Alternative:* evaluate inside the applications service with queries interleaved. Rejected: not
replayable without the database and hard to test edge cases.

Evaluation order (spec "Automated decision"): knockouts in `run_order`; if any fails, declined
with those codes and no score. Then, if any service was unavailable, referred with the
`REF_*_UNAVAILABLE` codes and no score. Otherwise score → band: `decline` gives `SC_LOW_SCORE`,
`refer` gives `REF_GREY_ZONE` and continues to the referral rules so all triggers are listed,
`autoApprove` continues. Any failed referral rule adds its code and refers. No codes means
approved. A declined decision carries only the knockout codes; unavailable sources are recorded
in `unavailable` but never added as reason codes to a decline. A knockout whose data source was unavailable is recorded as `not_evaluated`, not as
passed or failed.

### 2a. Application date from an injectable clock
The application date (used for age and years as a customer) comes from a `CLOCK` provider in
`packages/base` (default: the current date in Asia/Manila). The e2e tests bind it to
28 November 2026, so the spec's 746 and ₱8,050.00 hold whatever day the tests run; the date is
stored in the decision inputs, so a replay never reads the clock.

### 2. Inputs gathered once, before any write
The service calls the three ports in parallel, each wrapped in `withDeadline` with
`DECISION_SERVICE_TIMEOUT_MS` (default 3000). A `CoreUnavailableError` or any other adapter error
marks that source unavailable (logged without applicant data). The snapshot stored in the
decision is exactly what `decide` received: application values, application date, age on that
date, years as a customer, bureau report, KYC result, customer profile (or null), the grade E
rate used for the debt-to-income check, the new monthly payment at that rate, debt-to-income, and
the list of unavailable sources.
`withDeadline` and the timeout reader move to `packages/base/src/common/deadline.ts`, used by
products and applications (core cannot host it: it would import contracts' error, ADR-001 R2).

### 3. One transaction for application, decision and history
After deciding, a single transaction inserts the application (status = outcome), the decision
and two `application_events` (submitted by the user, decided by the system). Validation errors
and simulator failures happen before the transaction, so a rejected request stores nothing and a
crash cannot leave an application without its decision.

### 4. Repeated submit: unique `(created_by, submit_key)`
The form generates a UUID submit key when it opens and sends it in the body. The service first
looks up `(created_by, submit_key)`; if found and the applicant, product, amount and tenor match,
it returns that application without calling the simulators; if they differ it answers 409
`submit_key_reused`. Two concurrent first submissions race to the unique index; the loser catches the
unique violation and returns the winner's application. *Alternative:* an `Idempotency-Key`
header with a stored response. Rejected for now: one unique column is enough until booking, which
will need its own key.

### 5. Data model (`docs/ERD.md`)
- `applicants`: id, tenant_id, full_name, date_of_birth, employer. Seeded with `APPLICANT_SEED`.
- `applications`: id, tenant_id, reference (`APP-` + 4-digit sequence, shown in the UI),
  applicant_id, product_version_id, amount numeric(15,2), tenor_months, purpose,
  monthly_income numeric(15,2), consents (credit check, data processing, terms version) with
  `consented_at`, status (`approved` | `referred` | `declined`), created_by, created_at,
  submit_key, unique (created_by, submit_key).
- `decisions`: id, application_id (unique: one automated decision per application in this
  change), rule_set_id, rule_set_version, outcome, score, grade, band, rate numeric(5,2) and
  monthly_payment numeric(15,2) when approved, reason_codes text[], unavailable text[],
  inputs jsonb, rule_results jsonb, score_lines jsonb, decided_at.
- `application_events`: id, application_id, at, actor_id (null for the system), action
  (`submitted` | `decided`), detail jsonb (outcome, reason codes).
Money stays numeric in the database, decimal strings in JSON and decimal.js in code (ADR-003 R5).

### 6. Validation in one server function, mirrored in the form
`POST /applications` takes the body as-is and `checkShape` (in `applications/validate.ts`)
checks every field (presence, UUIDs, integer tenor, decimal-string amount and income with at most
two decimals, income above zero, purpose 1–120 characters, all three consents); the service then
adds the existence checks (applicant, product) and the limits of the published version
(`checkLimits`). All field errors come back in one RFC 9457 `errors` array with stable codes
(`required`, `amount_invalid`, `amount_out_of_range`, `tenor_invalid`, `tenor_out_of_range`,
`purpose_too_long`, `income_invalid`, `income_not_positive`, `applicant_unknown`,
`product_unknown`, `consent_required`, `submit_key_invalid`) (ADR-003 R1).
*Alternative:* a class-validator DTO for the shape. Rejected: the global ValidationPipe answers
before the service runs, so shape errors and "unknown applicant" could never come back together
(spec scenario "Other field errors"), and a missing field would report two codes. The backoffice
Zod schema mirrors the limits for early feedback; the server stays authoritative (engineering
standard 1).

### 7. Permissions
New catalog key `application.view` (area `applications`, level view), granted in the seed to the
loan officer, approver, loan operations and loan operations supervisor roles. The loan officer
also gets `products.view`: the New application form reads the published product's limits from
`GET /products` (added during implementation; the alternative, a separate limits endpoint, would
duplicate the products read). `GET /applicants`
and `POST /applications` require `application.create`. Per-stage visibility (e.g. operations
only seeing approved cases) is deferred to the booking change.

### 8. Backoffice
`features/applications/` with `types`, `api.ts` (DTO mapping), `schema.ts` (Zod), `data.ts`,
`queries.ts`, `actions.ts` (create), components for the list, the form (shadcn Field, Input,
Select, Checkbox, AlertDialog for confirmation) and the detail (decision panel, rule results,
inputs, history). Routes `/applications` and `/applications/[id]` prefetch only when `can()` passes. Status badges:
approved = success, referred = warning, declined = destructive, signed and booking requested =
info, booking failed = destructive, booked (shown as Disbursed) = success; a referral with an
unavailable code shows a "manual review" note naming the service. The proxy allowlist gains
`applicants` and `applications`. Added as the change grew:
- **New application is a side sheet** owned by the shell (`NewApplicationProvider` in the
  `(shell)` layout), so the sidebar shortcut and the Applications button open it in place on any
  page; it is hidden without `application.create`. On success it closes and goes to the
  Applications list with a toast naming the reference and decision. `/applications/new` only
  redirects to `/applications?new=1` for old links.
- **Application page layout**: header, a key-facts strip (amount, tenor, monthly repayment,
  score and grade), the next-step panel, then Summary / Decision details / History tabs (inactive
  tabs stay mounted and are hidden with CSS).
- **Closing and booking work lists** (`/closing/booking`, `/disbursements`, `/exceptions`) reuse
  `GET /applications?status=…` with a booking summary per row; rows open the application, where
  the action lives.
- **Sidebar next-step counts** from `GET /applications/next-steps`, prefetched by the shell
  layout and asked for only by users holding a step permission (`hasNextSteps`); polled every
  30 s because the next step is often someone else's action.

### 9. After approval: states and who moves them
```
approved ──(officer: e-sign ok)──▶ signed ──(maker: request)──▶ booking_requested
   ▲  └─(e-sign down: stays, event signature_failed)              │ (checker ≠ maker: release)
                                                                   ▼
                                    booking_failed ◀─(core down)── core: open account, disburse
                                         └─(checker: retry, same key)──▶ booked
```
Each transition is a conditional `UPDATE applications SET status = … WHERE id = … AND status IN
(…)` in the same transaction as its rows and event, so two clicks cannot move a case twice; a
miss answers 409 (`not_signable` / `not_bookable`). The officer acts for the borrower in step 4
because there is no borrower app in this release (scope decision); the e-signature port is what
a borrower channel would call later.

### 10. Disclosure from the decision, signed copy frozen
The disclosure is computed from the decision (add-on rate: total interest = amount × rate ×
tenor, equal to monthly × tenor − amount after the decision's rounding). At signing the exact
disclosure JSON is stored in `loan_agreements` with its SHA-256, so booking uses the signed
terms, never a recomputation; the checklist compares them with the decision.

### 11. Two new ports, simulators like the others
`ESignature.requestSignature({ requestKey, signerName, documentTitle, documentHash })` returns
`{ envelopeId, signedAt, certificate }`. `CoreLoanBooking.openLoanAccount({ key, customerId,
coreProductCode, amount, tenorMonths, rate, monthlyPayment })` returns `{ accountNumber }`;
`disburse({ key, accountNumber, amount, toAccount })` returns `{ reference }`. Both simulators
extend `SimulatedService` (keys `eSignature`, `coreBooking`; env `SIMULATED_ESIGN_MODE`,
`SIMULATED_CORE_BOOKING_MODE`) and appear on Configuration › Simulated services. The core
booking simulator remembers results by key, so a repeated key returns the first result; in
**timeout** mode it does the work and then never answers, which is exactly the "core opened the
account but the response was lost" case the retry must survive. Deadlines: `ESIGN_TIMEOUT_MS`
(new, default 3000) and the existing `CORE_TIMEOUT_MS`.

### 12. Booking rows and idempotency
`bookings` (one per application) holds the key (its id), maker, checker, disbursement account,
core account number, disbursement reference, status (`requested`, `failed`, `booked`) and the
last failure reason. The release does not hold a database transaction across core calls: it
calls core with the booking id as key, stores the account number as soon as it has one, and
marks the booking booked at the end with a conditional update. Two checkers releasing at once
both send the same key, so core still opens one account; the second conditional update is a
no-op. Failures set `failed` and the reason; the application becomes `booking_failed`, and a
failure is recorded only if the booking row actually changed (a parallel release may have booked
it). Every conditional update reads its row count through `updateCount()`: on Postgres, TypeORM's
`query()` returns `[rows, rowCount]` for an UPDATE, so checking the result's length would always
pass.

### 14. Instant navigation with cacheComponents
Next 16 with `cacheComponents` checks every navigation for a Suspense boundary around request-time
data. Each shell page has a `loading.tsx` re-exporting the shared `PageLoading` placeholder, so
moving between staff pages streams; the shell layout itself sets `instant = false` because it
reads the session and may redirect to `/login`; and the server `apiFetch` calls
`await connection()` first, so code after a personal, uncached API call (such as TanStack's
`Date.now()` when prefetching) is never treated as prerendering. A new staff page needs its own
`loading.tsx`.

### 13. Maker-checker
`booking.create` and `booking.check` are separate permissions held by different seeded roles,
and the release also refuses (403 `maker_checker`) a checker who requested the booking, so a
role holding both still cannot book alone.

## Risks / Trade-offs
- [Years as a customer depend on the application date, so Maria scores 757 from 15 Mar 2027] →
  the clock is injected (Decision 2a) and fixed in tests; the decision stores the date and the
  computed years, so replays are stable. Seeded dates of birth keep all three applicants inside
  21–65 until at least 2041.
- [Submit waits up to the deadline when a service times out (3 s)] → acceptable for a staff demo;
  the form shows a pending state and the timeout is configurable.
- [Rules by `kind` means v1's parameters are honoured but new rule shapes need code] → matches
  the read-only configuration of this release; noted as a limitation in the design notes.
- [Concurrent duplicate submits] → unique index plus catch-and-return (Decision 4).
- [`application.view` lets operations see referred and declined cases] → documented; narrowing
  it is left to a later change.
- [Simulator memory is per process] → restarting the API forgets core accounts already opened;
  acceptable for a demo, and the stored account number on the booking remains the record.
- [No separate exception queue or reconciliation report (LND-BKG-005)] → failed bookings show
  as "Booking failed" in the applications list and on the page with a retry; a queue is later.

## Migration Plan
The first migration creates the four tables and the reference sequence; a second adds
`loan_agreements` and `bookings` and widens the status and event checks; the seed adds applicants and
the permission grant (idempotent). Rollback: `db:revert` drops them. The dev database needs
`db:migrate` and `db:seed`.

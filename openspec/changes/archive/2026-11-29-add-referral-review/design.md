# Design

## Context
- `add-loan-application` (archived 2026-11-29) built capture, the automated decision, the
  disclosure, e-signature, maker-checker booking, the closing lists and the sidebar counts. A
  referred case (`status = referred`) currently has no actions.
- Seeded today (`packages/base/src/access/seed.ts`): Paolo Tan (`application.create`,
  `referral.review`, `terms.recommend`); Ben Ocampo and Rina Aquino (`application.view`,
  `referral.review`, `application.approve`, `reports.view`; limits ₱100,000 and ₱1,000,000 in
  `authority_limits`, one current row per user); Marco and Lara (booking). The seed is unchanged
  by this change. The reason-code catalog already has
  override (`OVR_INCOME_VERIFIED`, `OVR_RELATIONSHIP`), counter-offer (`CO_AFFORDABILITY`,
  `CO_THIN_FILE_LIMIT`) and decline codes.
- `BookingService` builds the offer with `decidedTerms()` from the decision's rate and monthly
  payment, and the checklist compares the signed agreement with those terms. Joel's decision has
  no rate (referred), so today it could never be signed.
- Conditional status moves already go through `move()` with `updateCount()` (TypeORM returns
  `[rows, rowCount]` for UPDATE).

## Goals / Non-Goals

**Goals:**
- Officer review, recorded information requests, recommendation with a matching reason code,
  approval within authority with maker-checker, and the approved terms flowing into the existing
  F1 signing and booking.
- Work queues and Approvals lists, sidebar counts for both, and the approver's limit visible
  before acting.

**Non-Goals:**
- Documents, statement analysis, borrower app, approver-edited terms (PRD §4.1/§7.4 allow an
  approver counter-offer; kept out by decision, the approver returns the case instead), an approval matrix by
  product or grade, assignment or round-robin routing, editing a recommendation in place, and the
  repayment schedule (mechanics 5a–5b; a separate change).

## Decisions

### 1. One `recommendations` row per round, never overwritten
`recommendations`: `id`, `application_id`, `round` (1, 2, …; unique per application),
`outcome` (`approve | counter_offer | decline`), `amount`, `tenor_months`, `rate`,
`monthly_payment` (null for decline), `reason_code` (FK `reason_codes`), `note`,
`recommended_by`, `recommended_at`, and the approver's `decision` (`approved | declined |
returned`, null while pending), `decided_by`, `decided_at`, `decision_note` (required for a
return: the reason for return). A recommendation inserts the next round; a decision is written
once on the open round (`decision IS NULL`, checked with `updateCount`) and never changed. A
Return keeps the round with its reason, so the officer and the next approver see why it came
back. The latest round is the current recommendation. *Alternative considered:* one row per
application replaced on each recommendation; rejected because a return and its reason would
then live only in event details, which is weak for an audit trail of credit decisions
(LND-CMP-010).

### 2. Statuses
`referred → recommended → approved | declined`, and `recommended → referred` on return. New
status `recommended` (badge "Awaiting approval", warning tone). History actions:
`info_requested`, `info_received`, `recommended`, `approval_approved`, `approval_declined`,
`approval_returned`. Every move uses `move()` from the expected status in one transaction with
its row and event, so two clicks or two approvers act once (409 for the second).

### 3. Pricing a recommendation
Approve and counter-offer use the published product version's rate for the decision's grade
(`product_rates`), or the highest product rate when the case was not scored (manual review,
the same conservative rate the DTI rule uses), and `addOnMonthlyPayment()` from the scorecard
(round half up to the centavo). Joel: 120,000 × 1.60% × 36 = 69,120 interest; (120,000 +
69,120) / 36 = 5,253.33. Amount and tenor are checked against the version's limits with the same
`checkLimits()` codes as capture. Approve uses the requested amount and tenor.

### 4. Reason codes and the note
A referred case has no automated approval to agree with, so every recommendation differs from
the automated outcome (mechanics 4c): a reason code is always required, of type `override` for
approve, `counterOffer` for counter-offer and `decline` for decline, plus a 1–500 character note.
Codes are validated against the catalog (`reason_mismatch` when the type is wrong).

### 5. Authority and maker-checker
The approver's limit is the current `authority_limits` row (`effective_to IS NULL`). Every
approval action (approve, decline, return) needs `limit ≥ case amount`: the recommended amount or,
for a decline recommendation, the requested amount; otherwise 403 `authority_exceeded`. This is
the strict reading of mechanics 4b ("an approver acts within a configured authority limit, and
cases above the limit are blocked"): a case above Ben's limit is blocked for him entirely and
waits for Rina. `recommended_by = me` is 403 `maker_checker` for every action (mechanics 1c).
"Escalation" is the shared Approvals list (scope decision: shared role queue, no assignment), and
its count only includes cases within the caller's limit.

### 5a. Who may do what with the seeded permissions
- `referral.review` ("open referred cases"; officer and approvers): the review panel with the
  triggers and earlier rounds, read-only for approvers.
- `terms.recommend` (officer only): recording information requests and statements received
  (F2 step 3 is in the loan officer's lane), the recommendation form and endpoint, and the Work
  queues count, so approvers get 0 there.
- `application.approve` (approvers): the approval actions and the Approvals count.
- Approvers now have next steps, so the backoffice `hasNextSteps()` gains `application.approve`
  (and `terms.recommend`).

### 6. Offered terms in one place
A function `offerTerms(case)` returns the approved recommendation's amount, tenor, rate and
monthly payment when `decision = approved` and outcome is approve or counter-offer, otherwise the
decision's terms (auto-approval). `ApplicationsService` uses it for the `offer` in the detail,
and `BookingService` for the disclosure to sign, the checklist and the core booking amount,
replacing `decidedTerms()`. The `applications.amount`/`tenor_months` columns keep the requested
values; the decision record is untouched, so replays still match.

### 6a. Approved terms on the page, not on the application row
The application keeps what the borrower asked for, so its decision stays reproducible. List rows
and the detail carry `approvedTerms` from the approved round (null until an approver approves);
the pages show those terms, with the request as a hint, and the offer's rate and repayment. No
copy is stored on `applications`: the approved round stays the only source.

### 7. API shape
- `POST /applications/:id/info-requests` `{ note }`, `POST /applications/:id/info-received`
  `{ verifiedMonthlyIncome, note? }` — `referral.review`, 200 with the detail.
- `POST /applications/:id/recommendation` `{ outcome, amount?, tenorMonths?, reasonCode, note }`
  — `terms.recommend`.
- `POST /applications/:id/approval` `{ action: approve | decline | return, note? }` —
  `application.approve`; note required for decline and return.
- Detail gains `recommendation` (terms, reason with staff wording, note, recommender, decision);
  list rows gain a short `recommendation` (amount, recommender name) for Approvals.
- `GET /applications/review-reasons` (`terms.recommend`) lists the override, counter-offer and
  decline codes for the recommendation form, because the decisioning API needs
  `decisioning.view`, which the officer does not hold.
- `GET /me` gains `authorityLimit` (current limit or null); `GET /applications/next-steps` gains
  `workQueues` and `approvals`.
- New service `ReferralService` in `packages/base/src/applications/`, next to `BookingService`.

### 8. Backoffice
- Next-step panel: `ReviewStep` for `referred` (triggers, info request, statements received with
  income, recommendation form with outcome radio group, amount and tenor for counter-offer,
  reason select filtered by type, note) and `ApprovalStep` for `recommended` (recommendation
  card; Approve, Decline, Return with confirmations; Approve disabled above
  `session.authorityLimit`; the recommender and non-approvers see who acts next).
- `/work/queues` and `/work/approvals` reuse the closing work-list view with two more lists
  (`referred`, `recommended`), each row opening the application. Sidebar: the existing My work ›
  Work queues and Approvals items get pages and counts; the My queue and Pending approvals
  shortcuts now land on real pages.
- Session type gains `authorityLimit`; mock sessions add Ben and Rina.

### 9. E-signature is sent automatically on approval
PRD F1 step 4 ("reviews disclosure, accepts and e-signs") is the borrower's action in the app, and
§7.1 says an auto-approved offer "goes straight to the borrower"; there is no staff "send" step.
So `BookingService.sendOnApproval()` runs right after an approval commits: from the controller
after an auto-approved submit, and from `ReferralService` after an approver approves (not from
`ApplicationsService`, which `BookingService` depends on). The channel is automatic: email, else
SMS, else in branch. The agreement's `sent_by` is null (nullable from this change's migration)
and the `sent_for_signature` event has no actor and `automatic: true`. An outage never undoes the
approval: the case stays `approved`, the failure is recorded, and `POST /applications/:id/signature`
becomes the officer's retry, by an optional channel. With the simulator the case is `signed`
right away, so the submit and approval responses already show it signed. The "send" button of
`add-loan-application` was a stand-in for the missing borrower app; this replaces it.

### 10. The borrower's chosen disbursement account, not a typed one
PRD F1 step 6 ("money arrives in the chosen account"), the booking story ("disburses to the
borrower's account") and "never re-type what the bank already knows" put the account choice with
the borrower. `applicants.disbursement_account` (this change's migration, seeded for the three
synthetic applicants) holds it; `POST /applications/:id/booking` takes no body, reads the account
from the applicant and stores it on the booking as before, and refuses with 409 `not_bookable`
when none is on file. Request booking becomes a confirmation showing the amount and the account
masked to its last four digits, and the checklist gains "Disbursement account on file". The
borrower app that would capture the choice is out of scope, so the seed stands in for it.

## Risks / Trade-offs
- [Submit and approval now wait for the e-signature call too (up to `ESIGN_TIMEOUT_MS`)] →
  acceptable for a staff demo; an outage still returns the approved case.
- [A return loses the previous recommendation's row] → the history keeps it (event detail has
  outcome, terms and reason); acceptable for the MVP.
- [Highest rate for unscored cases may be harsh] → only manual-review cases; documented, and the
  officer can still decline or counter-offer.
- [Counts for approvals depend on the caller's limit] → computed per caller in the API, not in
  the browser.
- [`/me` change touches every page's session] → additive field; existing consumers ignore it.

- [Reverting the migration loses the review] → down deletes the recommendation rounds and the
  review events, but an approved, signed or booked F2 case keeps its status, so it is left with
  no approval behind it. Revert only on a database without F2 cases past approval, or put such
  cases back to `referred` by hand; to change this migration on a database that has it, add a
  targeted SQL fix instead of reverting.

## Migration Plan
New migration: `recommendations` table; widen `applications_status_check` with `recommended`
and `application_events_action_check` with the six new actions; `applicants.disbursement_account`;
`loan_agreements.sent_by` nullable. Down reverts: drops `recommendations` and the account column,
fills a null `sent_by` with the application's creator, deletes the new events and moves
recommended cases back to `referred`. The applicant seed fills in each applicant's disbursement
account on rows that have none. The dev database needs `db:migrate` and `db:seed`.

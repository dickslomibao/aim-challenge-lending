## Why
F2 stops today at "Referred": Joel Reyes's ₱200,000 application is referred (score 610, grade C,
`REF_GREY_ZONE` + `REF_THIN_FILE`) and nobody can act on it. The challenge mechanics require the
human half: the loan officer reviews the referred case, recommends approval, decline or a
counter-offer with a recorded reason, and an approver decides within a configured authority
limit, with cases above the limit blocked (4a–4c); and the person who prepares an override
cannot approve it (1c). Once approved, the case must continue into the same e-signature and
booking flow F1 already uses, with the approved terms, not the requested ones.

PRD: F2 steps 2–10 (Joel Reyes: review, statements, ₱120,000 / 36-month counter-offer approved by
Rina Aquino within ₱1,000,000, then signing and booking), LND-WF-002 (work queues by role),
LND-WF-004 (authority by amount; the full matrix is out of scope), LND-WF-005 (maker-checker on
approval and override), LND-WF-006 (case view with the trigger), LND-WF-009 (counter-offer),
LND-AIS-011 (override captures a reason). Mechanics 4a–4c and 1c.
Artifact "What F1 and F2 need", item 09 (completes item 02).

## What Changes
- **Case review (4a)**: the application page of a referred case shows a review panel for users
  with `referral.review` (the officer and, per the seed, approvers): the referral triggers next to
  the applicant data, rule results, score and reason codes already on the page. Approvers can
  read it and record information; only users with `terms.recommend` (the officer) see the
  recommendation form.
- **Information requests (F2 steps 3–5, recorded, no files)**: the officer records "Requested 3
  months of bank statements", then "Statements received" with the verified monthly income read
  from them. Both are history entries; documents and statement analysis stay out of scope.
- **Recommendation (4b, 4c)**: the officer (`terms.recommend`) recommends **approve** (as
  requested), **counter-offer** (amount and tenor within the product limits) or **decline**, each
  with a reason code of the matching type (override, counter-offer, decline) and a note. Approve
  and counter-offer show the rate for the decision's grade and the add-on monthly repayment
  (Joel: ₱120,000 / 36 months at 1.60% = ₱5,253.33 a month). The case becomes **Awaiting
  approval**.
- **Approval within authority (4b, 1c)**: an approver (`application.approve`) approves or
  declines the recommendation, or returns it to the officer with a note. Approving needs an
  authority limit at least the recommended amount: Ben Ocampo (₱100,000) is blocked from Joel's
  ₱120,000 with 403 `authority_exceeded` and the case waits for Rina Aquino (₱1,000,000). The
  officer who recommended can never decide it (403 `maker_checker`). Approving makes the case
  **Approved** with the approved terms; declining makes it **Declined**; returning makes it
  **Referred** again.
- **Approved terms flow on**: the disclosure, e-signature, pre-booking checklist and core booking
  use the approved terms when an approval exists (Joel: ₱120,000 / 36 months, ₱5,253.33), and the
  decided terms otherwise (F1 unchanged). The decision record itself never changes, so it stays
  reproducible.
- **Work lists and counts**: My work › **Work queues** lists referred cases (open to everyone with
  `application.view`; counted only for users who can recommend);
  My work › **Approvals** lists cases awaiting approval with the amount, who recommended it and
  whether it is within the caller's limit. Sidebar counts gain `workQueues` and `approvals`
  (approvals counts only cases within the caller's limit, recommended by someone else).
- **Current user's limit**: `GET /me` also returns the caller's current authority limit (null if
  none), so the approval panel can say "Above your ₱100,000 limit" before anyone clicks.
- **E-signature on approval**: approval (automatic or by an approver) sends the disclosure for
  e-signature right away, by email, else SMS, else in branch; the officer only retries a failed
  send (design 9).
- **Borrower's chosen disbursement account**: the applicant record keeps the account the borrower
  chose; Request booking is a confirmation with nothing to type and books to that account, and
  is refused (409) when none is on file (design 10).
- **Number-only inputs**: amount fields show ₱ before the number, and amount and tenor fields drop
  anything but digits (and one decimal point for amounts) as they are typed, on the application
  pages and the user form's approval limit.
- **API**: `POST /applications/:id/info-requests` and `/info-received` (`terms.recommend`),
  `POST /applications/:id/recommendation` (`terms.recommend`), `POST /applications/:id/approval`
  (`application.approve`); `GET /applications?status=referred|recommended` feeds the lists.

Modules: `packages/base` (applications: recommendation and approval service, migration, offer
terms from the approval, next-step counts; access: limit on `/me`), `apps/api` (e2e tests),
`apps/backoffice` (review and approval panels on the application page, Work queues and
Approvals pages, sidebar counts, session type, messages), `docs/ERD.md`.

**Out of scope**: document upload, statement analysis and a borrower app; an approver changing the terms: PRD §4.1 and §7.4 let the approver counter-offer, but mechanics 4b only
need the officer's counter-offer, so the approver returns the case instead (decided 2026-11-29); escalation routing beyond "blocked until an approver with a
high enough limit acts" (shared approver queue, no assignment); the approval matrix by product and
grade (PRD LND-WF-004 full form); editing a recommendation in place; withdrawing applications;
the repayment schedule required by mechanics 5a–5b (a separate change: booking currently stores
the loan account and disbursement, not a schedule).

## Capabilities
### New Capabilities
- `referral-review`: reviewing a referred case, recording information requests, recommending
  approve, counter-offer or decline with a reason, and approving within an authority limit with
  maker-checker, plus the officer's and approver's work lists.

### Modified Capabilities
- `loan-applications`: offer, signing and booking use the approved terms when a recommendation was
  approved; the history gains review and approval entries; the next-step counts gain work queues
  and approvals; new statuses `recommended` (Awaiting approval).
- `staff-identity`: `GET /me` also returns the caller's current authority limit.
- `user-role-administration`: the approval limit field shows ₱ and accepts numbers only.

## Impact
- New table `recommendations` (one row per round, never overwritten, each with the approver's
  decision); the application status and history action checks widen; `applicants` gains
  `disbursement_account` (seeded) and `loan_agreements.sent_by` becomes nullable; no change to
  `decisions`.
- New endpoints under `applications`; `GET /me` gains one field; the session type in the
  backoffice gains `authorityLimit`.
- F1 still uses the decided terms, but two of its steps change: the agreement is sent for
  e-signature automatically on approval (no staff send), and booking goes to the borrower's
  chosen account (no typed account; `POST /booking` takes no body).
- `user-role-administration`: the approval limit field uses the shared number-only amount input.

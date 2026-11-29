# origination-funnel Specification

## Purpose
The origination funnel: how many applications submitted in a period were approved, declined,
are still in review, and were booked, overall and by product, so staff see where cases stall.

## Requirements

### Requirement: Funnel stages
For the caller's bank and a period, the funnel SHALL count applications submitted in the period
by where they are now: submitted; approved (auto-approved or approved by an approver, including
those since signed or booked); booked; declined; and still in review (referred or awaiting
approval). It SHALL give approved as a share of submitted, booked as a share of approved, and the
booked value (the amounts lent). Shares are percentages with one decimal; the page shows them as
whole percent.

#### Scenario: F1 and F2 in the funnel
- **GIVEN** in the period Maria's ₱150,000 auto-approved and booked, Joel's referral approved at ₱120,000 and signed, and Rosa declined
- **WHEN** the funnel is read
- **THEN** it shows 3 submitted, 2 approved (67% of submitted), 1 booked (50% of approved, ₱150,000.00 lent), 1 declined and 0 in review

#### Scenario: Still in review
- **GIVEN** Joel's application referred and not yet decided
- **WHEN** the funnel is read
- **THEN** it counts him as submitted and still in review, not approved or declined

### Requirement: Approval paths
The funnel SHALL split approved applications into auto-approved (the decision approved them) and
approved after review (referred, then approved by an approver), with the straight-through rate:
auto-approved as a share of approved.

#### Scenario: One automatic, one after review
- **GIVEN** Maria auto-approved and Joel approved by Rina after a referral
- **WHEN** the funnel is read
- **THEN** it shows 1 auto-approved, 1 approved after review and a straight-through rate of 50%

### Requirement: Money funnel
The funnel SHALL total the amounts requested by all submitted applications, the amounts approved
(the approved terms: an approver's counter-offer, else the request), the amounts booked (lent),
and how much counter-offers reduced the approved applications' requests, all as decimal strings.

#### Scenario: Counter-offer in pesos
- **GIVEN** Maria ₱150,000 booked, Joel ₱200,000 approved at ₱120,000, and Rosa ₱50,000 declined
- **WHEN** the funnel is read
- **THEN** requested is ₱400,000.00, approved ₱270,000.00, booked ₱150,000.00, and counter-offers reduced approvals by ₱80,000.00

### Requirement: Where cases stall
The funnel SHALL count the open applications of the period by the step they wait on: awaiting
review (referred), awaiting approval (recommended), approved but not signed, signed but not booked,
booking requested, and booking failed.

#### Scenario: Stalled steps
- **GIVEN** Joel referred and not reviewed, and Maria signed but not yet sent to booking
- **WHEN** the funnel is read
- **THEN** awaiting review is 1, signed but not booked is 1, and the other steps are 0

### Requirement: Stalled cases list
`GET /reports/origination-funnel/cases?stage=&from=&to=` SHALL list the period's applications
waiting on one step: reference, applicant, amount (approved terms when approved), when they reached
the step and the whole days waiting, longest waiting first, at most 100 cases. It SHALL need `reports.view` and
`application.view` (403 `forbidden` otherwise); an unknown step is 400 `validation` with `stage_invalid` on `stage`; the period follows the
funnel's rules (`date_invalid`, `date_range_invalid`).

#### Scenario: Who is waiting
- **GIVEN** Maria signed but not yet sent to booking
- **WHEN** Rina lists the "signed but not booked" step
- **THEN** she sees Maria's reference, ₱150,000.00 and 0 days waiting

#### Scenario: Longest waiting first
- **GIVEN** Maria signed three days ago and Joel signed today, neither sent to booking
- **WHEN** Rina lists the "signed but not booked" step
- **THEN** Maria comes first with 3 days waiting, then Joel with 0

#### Scenario: Counts without names
- **GIVEN** Leo Santiago, with `reports.view` but not `application.view`
- **WHEN** he asks for a stalled step's list
- **THEN** the response is 403 `forbidden`, while the funnel counts still load for him

### Requirement: By product
The funnel SHALL break the same counts down by product: submitted, approved, approval rate,
booked and booked value, one row per product with applications in the period.

#### Scenario: Personal loan row
- **GIVEN** the F1 and F2 applications above
- **WHEN** the funnel is read
- **THEN** there is one row, Personal loan, with 3 submitted, 2 approved, 67%, 1 booked and ₱150,000.00

### Requirement: Period
The period SHALL be a From and a To date, inclusive, counted on the submission day in the bank's
time zone (Asia/Manila), and SHALL default to the last 30 days ending today.

#### Scenario: Outside the period
- **GIVEN** an application submitted on 1 October 2026
- **WHEN** the funnel is read for 1 to 30 November 2026
- **THEN** it is not counted

### Requirement: Funnel API
`GET /reports/origination-funnel` (`reports.view`) SHALL return the stages, rates, booked value,
approval paths, money funnel, stalled-step counts and by-product rows for the caller's bank only, for `from` and `to` (`YYYY-MM-DD`). Invalid dates
SHALL be 400 `validation` with `date_invalid`, and From after To with `date_range_invalid`.
Without `reports.view` the response SHALL be 403 `forbidden`.

#### Scenario: Refused caller
- **GIVEN** Paolo Tan, without `reports.view`
- **WHEN** he requests the funnel
- **THEN** the response is 403 `forbidden`

#### Scenario: Invalid period
- **GIVEN** Rina, with `reports.view`
- **WHEN** she asks for from 2026-11-30 to 2026-11-01, and for from 2026-02-30
- **THEN** the first is 400 with `date_range_invalid` on `from`, the second 400 with `date_invalid` on `from`

### Requirement: Origination funnel page
Reports › Origination funnel SHALL show the period pickers, the counters, the funnel and money
bars, the approval paths, the outcomes, the stalled steps (each opening its list of cases, linked to
the case, for users with `application.view`), the by-product table, and a note that the Started
stage and the channel split need intake channels this release does not have. Without
`reports.view` it SHALL show a no-access message and load nothing.

#### Scenario: Rina reads the funnel
- **GIVEN** the F1 and F2 applications above
- **WHEN** Rina opens Reports › Origination funnel
- **THEN** she sees Submitted 3, Approved 2 (67% of submitted), Booked 1 (50% of approved, ₱150,000), the bars, Declined 1, In review 0, and the Personal loan row

#### Scenario: Opening a stalled step
- **GIVEN** Maria signed but not yet sent to booking
- **WHEN** Rina clicks "Signed, not booked"
- **THEN** a list shows Maria's reference (linking to the case), ₱150,000 and 0 days waiting

#### Scenario: Changing the period
- **GIVEN** Rina on the funnel
- **WHEN** she picks From 20 October and To 15 November
- **THEN** the funnel is requested again for that period

#### Scenario: No access
- **GIVEN** Paolo Tan, without `reports.view`
- **WHEN** he opens Reports › Origination funnel
- **THEN** he sees the no-access message and nothing is requested

### Requirement: Daily series
The funnel SHALL include every day of the period (bank's calendar) with the applications submitted
that day and how many of them are booked now, days without applications at zero.

#### Scenario: A week with F1, F2 and Rosa today
- **GIVEN** F1, F2 and Rosa's application submitted today and nothing earlier
- **WHEN** the funnel is read for the last seven days
- **THEN** it lists seven days, the first with 0 submitted and 0 booked, and today with 3 submitted and 1 booked

### Requirement: Outage summary
The funnel SHALL report how the period's applications fared when a service was down: how many were
decided while a decision source (bureau, KYC/AML, core customer) was unavailable, how many of those
were referred to a person and how many declined, how many each source affected, and for core
booking and e-signature the failed attempts, the cases they hit and how many of those cases went
through on retry.

#### Scenario: Bureau outage and a booking retry
- **GIVEN** Maria's application decided while the bureau was down, and another of hers whose booking failed when core was down and then succeeded on retry
- **WHEN** the funnel is read
- **THEN** it shows 1 decided during an outage, 1 referred, 0 declined, 1 for the bureau, and 1 booking failure on 1 case with 1 recovered

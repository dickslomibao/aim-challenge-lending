# referral-review Specification

## Purpose
Human review of referred loan applications: the loan officer reviews the case, records requests
for information, and recommends approval, a counter-offer or a decline with a reason; an approver
decides within their authority limit, never on their own recommendation.

## Requirements

### Requirement: Case review
A referred application's page SHALL show users with `referral.review` a review panel naming the
referral triggers (reason codes with staff wording, or the unavailable services). Users without
`referral.review` SHALL see that the case waits for a loan officer's review. Users with
`referral.review` but without `terms.recommend` (approvers) SHALL see the triggers and earlier
rounds read-only, with no information actions and no recommendation form.

#### Scenario: Joel's referral is reviewable
- **GIVEN** Joel's application referred with `REF_GREY_ZONE` and `REF_THIN_FILE`
- **WHEN** Paolo Tan opens it
- **THEN** the review panel names both triggers with their staff wording and offers the review actions

#### Scenario: Approver reads the review without the recommendation form
- **GIVEN** Joel's referred application
- **WHEN** Rina Aquino (approver: `referral.review`, no `terms.recommend`) opens it
- **THEN** she sees the triggers read-only, no information actions and no recommendation form, and that a loan officer requests information and recommends next

#### Scenario: Non-reviewer sees who acts next
- **GIVEN** Joel's referred application
- **WHEN** Marco Bautista (loan operations) opens it
- **THEN** there are no review actions and the page says it waits for a loan officer's review

### Requirement: Information requests
`POST /applications/:id/info-requests` (`terms.recommend`) SHALL record which documents from a
fixed list were requested; one still waiting cannot be requested again.
`POST /applications/:id/info-received` (same permission) SHALL record which waiting documents
arrived and, optionally, the verified monthly income. No files are uploaded and the status stays.
Both SHALL appear in the history, and each requested document SHALL show as waiting or received.

#### Scenario: Statements requested and received
- **GIVEN** Joel's referred application
- **WHEN** Paolo requests 3 months of bank statements and 3 latest payslips, then records the bank statements received with verified monthly income ₱60,000
- **THEN** the application lists the bank statements as received and the payslips as waiting, the history shows both entries by Paolo Tan with the documents and ₱60,000, and the status is still referred

#### Scenario: Approver cannot record information
- **GIVEN** Joel's referred application
- **WHEN** Rina Aquino records a request for information or documents received
- **THEN** both responses are 403 `forbidden`

### Requirement: Information request errors
A case that is not referred SHALL be refused with 409 `not_reviewable`. Invalid input SHALL be
400 `validation` with `items_required`, `item_invalid`, `item_already_requested` or
`item_not_requested` on `items`, or `income_invalid` or `income_not_positive` on
`verifiedMonthlyIncome`.

#### Scenario: Documents only from the list, once while waiting
- **GIVEN** Joel's referred application with a valid ID requested and waiting
- **WHEN** Paolo requests nothing, requests "fax", requests the valid ID again, or records payslips received
- **THEN** the responses are 400 `validation` with `items_required`, `item_invalid`, `item_already_requested` and `item_not_requested` on `items`

#### Scenario: Invalid verified income
- **GIVEN** Joel's referred application with bank statements requested
- **WHEN** Paolo records them received with income "0"
- **THEN** the response is 400 `validation` with `income_not_positive` on `verifiedMonthlyIncome`, and nothing is recorded

### Requirement: Recommendation
`POST /applications/:id/recommendation` (`terms.recommend`) SHALL record `approve`,
`counter_offer` or `decline` on a referred case, with a reason code of the matching type and a
1–500 character note, and make the case `recommended`. Each recommendation SHALL be a
new round (1, 2, …) and earlier rounds SHALL never change. A case that is not referred gets 409
`not_reviewable`; field errors are 400 `validation` (`outcome_invalid`, `reason_required`,
`reason_mismatch`, `note_required`).

#### Scenario: Reason must match the recommendation
- **GIVEN** Joel's referred application
- **WHEN** Paolo recommends a counter-offer with `OVR_INCOME_VERIFIED`, and then one with no reason code
- **THEN** the responses are 400 `validation` with `reason_mismatch` and `reason_required` on `reasonCode`

#### Scenario: Only referred cases
- **GIVEN** Maria's auto-approved application
- **WHEN** Paolo recommends on it
- **THEN** the response is 409 `not_reviewable`

#### Scenario: Refused recommender
- **GIVEN** Rina Aquino (approver, without `terms.recommend`)
- **WHEN** she recommends on Joel's referred application
- **THEN** the response is 403 `forbidden`

### Requirement: Recommendation pricing
An approve or counter-offer recommendation SHALL be priced with the product rate for the
decision's grade (the highest product rate when the case was not scored) and the add-on monthly
repayment. A counter-offer SHALL stay within the published product version's limits, otherwise
400 `validation` with `amount_out_of_range` or `tenor_out_of_range`.

#### Scenario: F2 counter-offer
- **GIVEN** Joel's referred application (grade C)
- **WHEN** Paolo recommends a counter-offer of ₱120,000 over 36 months with `CO_THIN_FILE_LIMIT` and a note
- **THEN** the application is `recommended` and the recommendation shows ₱120,000, 36 months, 1.60% a month and ₱5,253.33 a month, with the reason, the note and Paolo as recommender

#### Scenario: Counter-offer outside the product limits
- **GIVEN** Joel's referred application
- **WHEN** Paolo recommends a counter-offer of ₱600,000
- **THEN** the response is 400 `validation` with `amount_out_of_range` on `amount`

### Requirement: Approval within authority
Every `POST /applications/:id/approval` action (`application.approve`) SHALL require the
approver's current limit to be at least the case amount (the recommended amount, or the
requested amount for a decline recommendation), else 403 `authority_exceeded` and the case stays
`recommended`. The recommender SHALL get 403 `maker_checker`; a case that is not `recommended`
SHALL get 409 `not_approvable`.

#### Scenario: Ben is blocked above his limit
- **GIVEN** the same recommendation of ₱120,000
- **WHEN** Ben Ocampo (limit ₱100,000) approves, declines or returns it
- **THEN** each response is 403 `authority_exceeded`, the application stays `recommended`, and Rina can still decide it

#### Scenario: A decline recommendation uses the requested amount
- **GIVEN** Paolo recommends declining Joel's ₱200,000 application
- **WHEN** Ben tries to decide it, and then Rina approves the recommendation
- **THEN** Ben gets 403 `authority_exceeded`, and Rina's approval makes the application `declined`

#### Scenario: Recommender cannot approve
- **GIVEN** a recommendation made by a user who also holds `application.approve`
- **WHEN** that user approves it
- **THEN** the response is 403 `maker_checker` and nothing changes

#### Scenario: Refused approver
- **GIVEN** Paolo Tan (loan officer, without `application.approve`)
- **WHEN** he approves a recommended case
- **THEN** the response is 403 `forbidden`

### Requirement: Approval outcomes
An approver SHALL `approve`, `decline` or `return` a recommended case. Approve SHALL make the
case `approved` with the recommended terms (`declined` for a decline recommendation) and send its
disclosure for e-signature automatically; decline SHALL make it `declined`; return SHALL send it
back to `referred` with a required reason for return, kept on that round with the approver and
the time.

#### Scenario: F2 approved by Rina
- **GIVEN** Joel's counter-offer of ₱120,000 / 36 months recommended by Paolo, after Paolo recorded that the statements were received
- **WHEN** Rina Aquino (limit ₱1,000,000) approves it
- **THEN** the application is `approved` with the approved terms ₱120,000, 36 months, ₱5,253.33 a month, and the history shows Rina's approval

#### Scenario: Declined by the approver
- **GIVEN** a recommended case
- **WHEN** Rina declines it with a note
- **THEN** the application is `declined` and the history shows her decline and note

#### Scenario: Returned to the officer
- **GIVEN** Joel's counter-offer of ₱120,000 recommended by Paolo
- **WHEN** Rina returns it with the reason "Check the employer", and Paolo then recommends ₱100,000
- **THEN** the case was `referred` after the return; round 1 (₱120,000) is still recorded as returned by Rina with "Check the employer"; the new recommendation is round 2, and approving acts on round 2 only

### Requirement: Review panel
For a referred case and a user with `terms.recommend`, the next-step panel SHALL show the
requested documents with their status; Request information (document checkboxes only); Record
received (the waiting documents, optional verified income); and Approve as requested,
Counter-offer and Decline, each a modal with only its fields. Other users with `referral.review`
SHALL see the triggers and earlier rounds read-only. API errors SHALL show as a toast.

#### Scenario: Officer recommends from the page
- **GIVEN** Paolo on Joel's referred application
- **WHEN** he clicks Counter-offer, enters ₱120,000 and 36 months in the modal, picks `CO_THIN_FILE_LIMIT`, writes a note and submits
- **THEN** the page shows Awaiting approval with the recommended terms

### Requirement: Approval panel
For a recommended case the panel SHALL show the recommendation (terms, reason, note,
recommender) and, for a user with `application.approve` who did not recommend it, Approve,
Decline and Return, each opening a modal for the reason (optional to approve, required to
decline or return); all three SHALL be disabled, with the reason shown, when the case amount is
above the user's limit.

#### Scenario: Above the approver's limit
- **GIVEN** Ben Ocampo on Joel's application recommended at ₱120,000
- **WHEN** the page loads
- **THEN** Approve, Decline and Return are all disabled with "Above your ₱100,000 limit. An approver with a higher limit must decide."

### Requirement: Confirming a decline recommendation
For a decline recommendation the approver's actions SHALL be Confirm decline (a modal naming the
officer's reason code; confirming declines the case) and Return to officer, without Approve or
Decline.

#### Scenario: Confirm decline
- **GIVEN** Paolo's decline recommendation on Joel's case, within Rina's limit
- **WHEN** Rina opens it
- **THEN** she sees Confirm decline and Return to officer, not Approve or Decline; Confirm decline opens a modal naming the reason code, and confirming declines the case

### Requirement: Earlier rounds
The review and approval panels SHALL list earlier rounds with their outcome, terms, reason
code, note and recommender and, for a returned round, who returned it, when, and the reason for
return.

#### Scenario: Earlier rounds on the page
- **GIVEN** Joel's round 1 returned by Rina with "Check the employer"
- **WHEN** Paolo opens the case to recommend again, and later Rina opens round 2
- **THEN** both see round 1 with ₱120,000, "Returned by Rina Aquino" and "Reason for return: Check the employer"; Rina's panel shows round 2 as the recommendation to decide

### Requirement: Work queues and Approvals lists
My work › **Work queues** SHALL list referred cases and My work › **Approvals** SHALL list
recommended cases with the amount, recommender and whether it is within the caller's limit; rows
open the application.

#### Scenario: Approvals list
- **GIVEN** Joel's recommended application
- **WHEN** Rina opens My work › Approvals
- **THEN** Joel's case is listed with ₱120,000, recommended by Paolo Tan, within her limit, and the row opens the application

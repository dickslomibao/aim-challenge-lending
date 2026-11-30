# browser-tests Specification

## Purpose

A repeatable browser test suite that drives the staff app as the seeded users through the required
lending journeys, failure cases and visible rules, isolated from any developer's working data.
The stack's refusals (wrong database, busy port) are tested on every run; "Dev stack untouched",
"Watching a run" and "A failing test leaves evidence" concern running the suite itself and are
verified by hand before merging.

## Requirements

### Requirement: Isolated test stack
The browser test suite SHALL run against its own API and backoffice on ports 3996 and 3901 and the
`whitebank_lending_test` database. Before each run it SHALL reset that database and seed it. It
SHALL refuse to reset a database whose name does not end in `_test`, and it SHALL NOT use ports
3000 or 3001, the backoffice's `.next` folder or the `whitebank_lending` database.

#### Scenario: Dev stack untouched
- **GIVEN** a developer's API on 3000 and backoffice on 3001 running against `whitebank_lending`
- **WHEN** the browser suite runs
- **THEN** it starts its own servers on 3996 and 3901, and `whitebank_lending` and the dev servers are unchanged afterwards

#### Scenario: Wrong database refused
- **GIVEN** the test database URL pointing at `whitebank_lending`
- **WHEN** the suite starts
- **THEN** it stops before resetting anything, naming the database it refused

#### Scenario: Port already taken
- **GIVEN** something already listening on 3996 or 3901
- **WHEN** the suite starts
- **THEN** it stops with a message naming the port, rather than testing against that server

### Requirement: One command with evidence on failure
The suite SHALL run with one command, headless by default, and SHALL also run headed or in
Playwright's UI mode so a person can watch. For a failed test it SHALL keep a screenshot, a video
and a trace.

#### Scenario: Watching a run
- **WHEN** a developer runs the suite headed
- **THEN** a browser window shows each journey as it runs

#### Scenario: A failing test leaves evidence
- **GIVEN** a test whose expected text never appears
- **WHEN** the suite runs
- **THEN** the report for that test holds a screenshot, a video and a trace of the run

### Requirement: F1 journey in the browser
The suite SHALL drive an auto-approved loan from application to booking (PRD F1) through the UI.

#### Scenario: Maria auto-approved and booked
- **GIVEN** every simulated service working
- **WHEN** Paolo submits Maria Santos for ₱150,000 over 24 months with an income of ₱78,000, Marco requests booking, and Lara books and disburses
- **THEN** the case shows Approved and then Signed after Paolo's submit, and Disbursed with a loan account number and a disbursement reference after Lara's release; the Repayment schedule tab lists 24 instalments marked as reconciled, and the History tab shows the submit, the decision, the signature, Marco's request and Lara's booking

### Requirement: Decision record in the browser
The suite SHALL show that a case's decision record can be read in the browser: what the decision
used, how each rule and score line came out, and which rule set version decided it (mechanics 3d).

#### Scenario: Decision details show the record
- **GIVEN** Joel's referred application
- **WHEN** Paolo opens the case and its Decision details tab
- **THEN** the decision names "Rule set v1"; the tab shows the inputs the decision used (including the bureau file and the debt-to-income), each rule's result, and the score lines with their points adding up to the score; and the referral-band reason reads "Score in the referral band (600 to 699)"

### Requirement: F2 journey in the browser
The suite SHALL drive a referred loan through review, approval within authority limits and
booking (PRD F2) through the UI.

#### Scenario: Joel referred, counter-offered and booked
- **GIVEN** every simulated service working
- **WHEN** Paolo submits Joel Reyes for ₱200,000 over 36 months with an income of ₱60,000, recommends a counter-offer of ₱120,000 over 36 months with `CO_THIN_FILE_LIMIT`, Rina approves it, and Marco and Lara book it
- **THEN** the case first shows Referred with `REF_GREY_ZONE` and `REF_THIN_FILE`, then Awaiting approval with the counter-offer terms, then Signed with ₱5,253.33 a month, and finally Disbursed for ₱120,000.00

#### Scenario: Approver above their limit
- **GIVEN** Joel's counter-offer of ₱120,000 awaiting approval
- **WHEN** Ben Ocampo (limit ₱100,000) opens the case
- **THEN** Approve, Decline and Return are disabled and the page says the amount is above his ₱100,000 limit

### Requirement: Failure and retry journeys in the browser
The suite SHALL show in the browser that an unavailable simulated service fails safely and that a
retry completes without duplicates. It SHALL switch services through Configuration › Simulated
services as the tenant admin, and SHALL return every service to Working after each test.

#### Scenario: Bureau outage refers
- **GIVEN** the credit bureau switched to Outage by Leo
- **WHEN** Paolo submits Maria Santos for ₱150,000 over 24 months
- **THEN** the case shows Referred with the bureau-unavailable reason and no score, not Declined

#### Scenario: Core booking timeout, then a safe retry
- **GIVEN** Maria's signed application with booking requested by Marco, and core booking switched to Timeout
- **WHEN** Lara releases it, Leo switches core booking back to Working, and Lara releases it again from the case
- **THEN** the first release leaves the case showing that core banking was unavailable with a retry action, and the second shows Disbursed with one loan account number and disbursement reference; the History tab shows the failed release followed by exactly one booking, and the Repayment schedule tab lists one schedule of 24 instalments

#### Scenario: Core booking outage, then a retry from Booking exceptions
- **GIVEN** Maria's signed application with booking requested by Marco, and core booking switched to Outage
- **WHEN** Lara releases it, opens Closing and booking › Booking exceptions, opens the case from there after Leo switches core booking back to Working, and retries
- **THEN** the release leaves the case Booking failed with the message that core banking was unavailable and nothing was booked twice; the case is listed under Booking exceptions; and the retry shows Disbursed with one loan account number

#### Scenario: E-signature outage, then a retry
- **GIVEN** e-signature switched to Outage
- **WHEN** Paolo submits Maria (auto-approved), Leo switches e-signature back to Working, and Paolo clicks Retry sending and confirms
- **THEN** the case stays Approved with the failed send in its history until the retry, and then shows Signed

### Requirement: Automated decision outcomes in the browser
The suite SHALL show each automated outcome a loan officer can get on submit, with its reason codes.

#### Scenario: Knockout decline
- **WHEN** Paolo submits Rosa Villanueva for ₱100,000 over 12 months
- **THEN** the case shows Declined with `KO_SANCTIONS` only, and offers no review or booking actions

#### Scenario: Amount above the auto-approve limit
- **WHEN** Paolo submits Maria Santos for ₱350,000 over 36 months with an income of ₱150,000
- **THEN** the case shows Referred with `REF_AMOUNT_ABOVE_AUTO`

#### Scenario: KYC timeout refers
- **GIVEN** KYC and AML switched to Timeout by Leo
- **WHEN** Paolo submits Joel Reyes for ₱200,000 over 36 months
- **THEN** after the decision deadline the case shows Referred with the KYC-unavailable reason, not Declined

### Requirement: Referral outcomes in the browser
The suite SHALL drive every path a referred case can take through review and approval, beyond the
F2 counter-offer, as the seeded loan officer and approvers.

#### Scenario: Information requested and received
- **GIVEN** Joel's referred application
- **WHEN** Paolo requests 3 months of bank statements and the 3 latest payslips, then records the bank statements received with a verified monthly income of ₱60,000
- **THEN** the case lists the bank statements as received and the payslips as waiting, the history shows both entries by Paolo with ₱60,000, and the case is still Referred

#### Scenario: Who acts next on a referred case
- **GIVEN** Joel's referred application
- **WHEN** Rina opens it, and then Marco opens it
- **THEN** Rina sees the triggers read-only with no recommendation form and is told a loan officer recommends next; Marco sees no review actions and is told the case waits for a loan officer's review

#### Scenario: Approve recommendation with an override reason
- **GIVEN** Joel's referred application
- **WHEN** Paolo recommends Approve with `OVR_INCOME_VERIFIED` and a note, and Rina approves it
- **THEN** the case shows Awaiting approval with ₱200,000 over 36 months and the reason, then Approved and Signed on those terms

#### Scenario: An override needs a reason
- **GIVEN** Joel's referred application
- **WHEN** Paolo opens Approve as requested, looks at the reason list, and submits with a note but no reason code
- **THEN** the reason list offers only override reasons (`OVR_…`), the submit is refused with the reason marked as required, and the case is still Referred with no recommendation

#### Scenario: Counter-offer outside the product limits
- **GIVEN** Joel's referred application
- **WHEN** Paolo submits a counter-offer of ₱600,000 over 36 months with `CO_THIN_FILE_LIMIT` and a note
- **THEN** the review panel shows that the amount is outside the product's range, and the case is still Referred with no recommendation

#### Scenario: Recommender sees who decides next
- **GIVEN** Paolo's counter-offer on Joel's case awaiting approval
- **WHEN** Paolo opens the case
- **THEN** the case shows Awaiting approval with his recommendation and offers him no Approve, Decline or Return action

#### Scenario: Approver declines a recommendation
- **GIVEN** Joel's counter-offer of ₱120,000 awaiting approval
- **WHEN** Rina clicks Decline, writes a note and confirms
- **THEN** the case shows Declined, and its history shows Rina's decline with the note

#### Scenario: Returned to the officer, then a second recommendation
- **GIVEN** Joel's counter-offer of ₱120,000 awaiting approval
- **WHEN** Rina returns it with "Check the employer", Paolo opens the case and recommends a counter-offer of ₱100,000 over 36 months, and Ben opens it
- **THEN** after the return the case shows Referred with round 1 (₱120,000, "Returned by Rina Aquino", "Reason for return: Check the employer"); after Paolo's recommendation it shows round 2 as the one to decide with round 1 still listed; and Ben, whose ₱100,000 limit now covers it, can approve round 2, after which the case shows the approved terms of ₱100,000 over 36 months (signed automatically) and the history shows Ben's approval

#### Scenario: Decline recommendation confirmed
- **GIVEN** Joel's referred application for ₱200,000
- **WHEN** Paolo recommends Decline with a reason and a note, Ben opens it, and then Rina opens it and confirms
- **THEN** Ben's actions are disabled above his ₱100,000 limit (the requested amount counts); Rina sees Confirm decline and Return to officer but not Approve or Decline, the confirm modal names the officer's reason code, and confirming makes the case Declined

#### Scenario: Approvals list
- **GIVEN** Joel's counter-offer of ₱120,000 awaiting approval
- **WHEN** Rina opens My work › Approvals
- **THEN** Joel's case is listed with ₱120,000, recommended by Paolo Tan and within her limit, and the row opens the case

### Requirement: Segregation of duties in the browser
The suite SHALL show that the UI reflects the backend's role boundaries for the seeded roles.

#### Scenario: Maker cannot check their own booking
- **GIVEN** a booking Marco requested
- **WHEN** Marco opens the case
- **THEN** there is no Book and disburse action and the page says a second person must check the booking

#### Scenario: Compliance is read-only
- **GIVEN** Joel's referred application and Maria's signed application
- **WHEN** Diane Yu (compliance) opens each
- **THEN** she sees each case's status and details but no review, recommendation, booking or retry action

#### Scenario: Navigation by role
- **WHEN** Paolo, Ben, Marco, Lara, Leo and Diane each sign in
- **THEN** each sidebar shows exactly the groups and links that `backoffice-navigation` gives their permissions; for example, Paolo sees the Operations group and Configuration › Products only, with no Oversight group, and Leo sees no Operations group

#### Scenario: No access page
- **GIVEN** Paolo signed in
- **WHEN** he opens the Configuration › Users and roles address directly
- **THEN** the page says he has no access, and no user list is shown

### Requirement: Audit trail in the browser
The suite SHALL show that the steps of a journey appear in Compliance › Audit log with who did
them and when, and that the log's hash chain is verified (mechanics 5d, LND-PLT-004).

#### Scenario: Audit log shows the F1 journey
- **GIVEN** Maria's application submitted by Paolo, booking requested by Marco and booked by Lara
- **WHEN** Diane opens Compliance › Audit log and searches for the case reference
- **THEN** the rows name the reference and show, newest first, Lara Gomez's booking, Marco Bautista's booking request and Paolo Tan's submission among the system's decision and signing events, each with a time, and the page says the chain is verified

### Requirement: Validation and persistence in the browser
The suite SHALL show that the application form rejects bad input with field errors and that a
submitted case keeps its status across a refresh.

#### Scenario: Out-of-limit and incomplete application
- **GIVEN** Paolo on the new application form
- **WHEN** he submits ₱10,000 over 48 months, and then submits with no applicant chosen
- **THEN** the amount and tenor fields show the product's limits, then the applicant field shows that it is required, and no application is created

#### Scenario: Letters never reach a number field
- **WHEN** Paolo types "15a0,000" in the amount and "2x4" in the tenor
- **THEN** the amount shows ₱150,000 and the tenor shows 24

#### Scenario: Status survives a refresh
- **GIVEN** Joel's referred application open in the browser
- **WHEN** the page is reloaded and Paolo signs in again
- **THEN** the case still shows Referred with the same reason codes

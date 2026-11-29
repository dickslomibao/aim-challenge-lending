## ADDED Requirements

### Requirement: Status and step headings
The application page SHALL show the status as a large badge right next to its title. The
action side of every next step SHALL open with a title naming the step and, for the user who
acts, one line on what to do; other users SHALL see the title and their "waiting for…" note.

#### Scenario: Status at a glance
- **GIVEN** Maria's approved application
- **WHEN** the page loads
- **THEN** "Approved" shows as a large badge beside "APP-… · Maria Santos"

#### Scenario: Step headings
- **GIVEN** Joel's referred application
- **WHEN** Paolo and then Rina open it
- **THEN** both see "Review and recommend" on the action side; only Paolo sees the instruction line under it

### Requirement: Masked disbursement account
Wherever the borrower's disbursement account is shown (booking details, the history, the
Request booking and Book and disburse modals, and the Disbursements list), it SHALL show only
its last four digits (`****7890`) with an eye button that shows the full number and hides it
again; in a list the button SHALL not open the row. The loan account and disbursement reference
stay visible.

#### Scenario: Masked disbursement account
- **GIVEN** Maria's requested booking to 001234567890
- **WHEN** Lara opens it
- **THEN** the booking details show `****7890`, the eye shows 001234567890 and a second click hides it

### Requirement: History timeline and aligned reason codes
The History tab SHALL show events as cards in rows read left to right (as many columns as fit, up
to four), joined through their middle, with a return line from the end of each row to the start
of the next; cards in a row share its height, and in one column the cards stack with no lines.
Reason-code lists SHALL put the codes in one column and their wording, aligned, in the next.

#### Scenario: History timeline
- **GIVEN** an application with six events in a panel wide enough for four columns
- **WHEN** the History tab is shown
- **THEN** there are two rows, four joining lines and one return line; in one column there are none

#### Scenario: Reason codes line up
- **GIVEN** Joel's referred application
- **WHEN** the decision is shown
- **THEN** the codes sit in one column and their wording starts at the same edge, each chip one line tall

### Requirement: Approved terms shown
Once an approver approves a recommendation, the application (list rows and detail) SHALL carry
`approvedTerms` (amount and tenor); before that, and for an auto-approval, it SHALL be null. The
requested `amount` and `tenorMonths` SHALL never change. The key facts and the lists SHALL show
the approved terms, with the request as a hint where it differs, and the offer's rate and
repayment; the Request panel SHALL keep the request as submitted.

#### Scenario: Approved terms shown
- **GIVEN** Joel's ₱200,000 / 36 months request and Paolo's counter-offer of ₱120,000 / 36 months
- **WHEN** Rina approves it and the application is read
- **THEN** `approvedTerms` is ₱120,000 / 36 months while `amount` stays ₱200,000; the key facts show ₱120,000 with "Requested ₱200,000" and ₱5,253.33 a month at 1.60%, and the Request panel still shows ₱200,000

### Requirement: Amount and tenor inputs
Every peso amount field on the application pages (New application amount and monthly income;
the counter-offer amount and the verified monthly income in the review modals) SHALL show the
peso sign (₱) before the number and SHALL accept only digits and one decimal point: other
characters SHALL be dropped as they are typed, thousands separators SHALL be added, and at most
two decimals SHALL be kept. The value SHALL be sent as a decimal string. Every tenor field
(months) SHALL accept digits only.

#### Scenario: Letters never reach an amount
- **GIVEN** Paolo on New application
- **WHEN** he types "15a0b000" in the amount
- **THEN** the field shows ₱ and "150,000", and the application is submitted with amount "150000"

#### Scenario: Tenor takes digits only
- **GIVEN** Paolo on New application
- **WHEN** he types "2x4" in the tenor
- **THEN** the field shows "24"

## MODIFIED Requirements

### Requirement: Offer disclosure
An approved application SHALL carry a disclosure statement built from its offered terms: the
approved recommendation's amount, tenor, rate and monthly repayment when an approver approved one,
otherwise the decision's (auto-approval). It states amount, tenor, monthly add-on rate, monthly
repayment, total repayable (monthly repayment × tenor) and total interest (total repayable −
amount), with the terms version. Amounts SHALL be decimal
strings. The disclosure SHALL be returned with the application while it is approved, and the
signed copy SHALL be returned once it is signed. The repayment schedule itself is owned by core
banking and is not part of the disclosure.

#### Scenario: F1 disclosure
- **GIVEN** Maria's approved application (₱150,000, 24 months, 1.20%)
- **WHEN** a reader opens it
- **THEN** the disclosure shows monthly repayment ₱8,050.00, total repayable ₱193,200.00 and total interest ₱43,200.00

#### Scenario: No disclosure without approval
- **GIVEN** Joel's referred application
- **WHEN** a reader opens it
- **THEN** no disclosure is returned

#### Scenario: F2 disclosure from the approved counter-offer
- **GIVEN** Joel's counter-offer of ₱120,000 / 36 months approved by Rina
- **WHEN** a reader opens it
- **THEN** the disclosure shows ₱120,000, 36 months, 1.60%, monthly repayment ₱5,253.33, total repayable ₱189,119.88 and total interest ₱69,119.88, not the requested ₱200,000

### Requirement: Booking with maker-checker
`POST /applications/:id/booking` (maker, `booking.create`) SHALL request booking of a signed
application after the pre-booking checklist passes (an approved application, agreement signed,
signed terms equal to the offered terms: the approved recommendation's, or the decision's for an
auto-approval), to the disbursement account the borrower chose, kept on the applicant record
(10 to 16 digits). Staff SHALL NOT type the account: an account in the request body SHALL be
ignored, and an applicant with no valid account on file SHALL be refused with 409
`not_bookable`. The application SHALL become `booking_requested`. `POST /applications/:id/booking/release` (checker,
`booking.check`) SHALL be refused with 403 `maker_checker` when the checker requested the
booking; otherwise it SHALL open the loan account in core banking with the signed terms, store
the core account number, disburse the amount to the disbursement account, store the disbursement
reference, and mark the application `booked`. Both steps SHALL refuse an application in the
wrong state with 409 `not_bookable`. Every request, booking and failure SHALL be recorded in the history.

#### Scenario: F1 booked with maker-checker
- **GIVEN** Maria's signed application
- **WHEN** Marco Bautista requests booking (Maria's chosen account on file is 001234567890) and Lara Gomez releases it
- **THEN** the application is `booked` with a core loan account number and a disbursement reference for ₱150,000.00 to 001234567890, and the history shows Marco's request and Lara's booking

#### Scenario: Same person cannot check
- **GIVEN** a booking requested by Marco
- **WHEN** a user with both `booking.create` and `booking.check` who made the request tries to release it
- **THEN** the response is 403 `maker_checker` and nothing is booked

#### Scenario: Checklist not met
- **GIVEN** Maria's approved but unsigned application
- **WHEN** Marco requests booking
- **THEN** the response is 409 `not_bookable`

#### Scenario: Invalid disbursement account
- **GIVEN** Maria's signed application and no valid disbursement account on her applicant record (none, or "12-34")
- **WHEN** Marco requests booking
- **THEN** the response is 409 `not_bookable` and the application stays `signed`; with her account on file, an account typed in the request is ignored and the booking goes to 001234567890

#### Scenario: F2 booked with the approved terms
- **GIVEN** Joel's approved counter-offer, signed
- **WHEN** Marco requests booking and Lara releases it
- **THEN** core opens the loan account for ₱120,000 over 36 months at 1.60% (₱5,253.33 a month) and disburses ₱120,000.00

### Requirement: Activity history
Every state change of an application SHALL be recorded with who did it, what happened and when:
the submission by the loan officer, the decision by the system with its outcome and reason
codes, information requests and their receipt, the recommendation, the approver's approval,
decline or return, the e-signature (and failed attempts), the booking request, failed bookings
and the booking. The history SHALL be returned with the application, oldest first.

#### Scenario: Submitted and decided
- **GIVEN** Paolo has submitted Joel's application
- **WHEN** it is read
- **THEN** the history shows "submitted" by Paolo Tan, then "referred" by the system with `REF_GREY_ZONE` and `REF_THIN_FILE`, each with a time

#### Scenario: Referral history
- **GIVEN** Joel's application through statements requested and received, Paolo's counter-offer and Rina's approval
- **WHEN** it is read
- **THEN** the history shows, in order, submitted, decided (referred), information requested, information received (₱60,000), recommended (counter-offer, `CO_THIN_FILE_LIMIT`) by Paolo Tan and approved by Rina Aquino

### Requirement: Next-step counts
`GET /applications/next-steps` (requires `application.view`) SHALL return, for the signed-in
user, how many cases wait for their next step, keyed by sidebar item: `applications` (approved
offers they created whose automatic e-signature send failed, to retry; needs `application.create`), `booking` (signed
cases to request, with `booking.create`, plus bookings requested by someone else to check, with
`booking.check`) `bookingExceptions` (failed bookings to retry; needs `booking.check`), `workQueues` (referred
cases waiting for a recommendation; needs `terms.recommend`, so approvers who can only open
referred cases get 0) and `approvals` (recommended cases within the user's
authority limit, by the recommended or, for a decline, the requested amount, that someone else
recommended; needs `application.approve`).
Counts for permissions the user lacks SHALL be 0. The sidebar SHALL show each non-zero count as a
badge on its item and the total on its section, refreshing after the user's own actions and
periodically for others'.

#### Scenario: Counts follow who acts next
- **GIVEN** an approved case from Paolo, a signed case, a booking requested by Marco, and a failed booking requested by Marco
- **WHEN** Paolo, Marco and Lara each ask for their counts
- **THEN** Paolo has 1 under Applications, Marco has 1 under Booking (not the bookings he requested himself), and Lara has 1 under Booking and 1 under Booking exceptions

#### Scenario: Sidebar badges
- **GIVEN** Lara with 2 bookings to check and 1 failed booking
- **WHEN** the sidebar loads
- **THEN** Booking shows 2, Booking exceptions shows 1, Closing and booking shows 3, and sections with nothing waiting show no badge

#### Scenario: Review and approval counts
- **GIVEN** Joel's referred application, and another case recommended by Paolo at ₱120,000
- **WHEN** Paolo, Rina and Ben ask for their counts
- **THEN** Paolo has 1 under Work queues; Rina has 0 under Work queues and 1 under Approvals; Ben has 0 under Work queues and 0 under Approvals (above his ₱100,000 limit)

### Requirement: Automated decision
Submitting an application SHALL decide it at once against the published rule set, in this
order: knockout rules (any failure declines it); the score from the scorecard; the band (below
600 declines, 600–699 refers, 700 and above continues); the referral rules (any failure refers
it); otherwise it is approved. Its status SHALL become `approved`, `referred` or `declined`. Every
decline and referral SHALL carry the reason codes of the rules or band that caused it; a referral
SHALL list each trigger. An approval SHALL carry the grade, the product's monthly add-on rate for
that grade, and the monthly repayment, as exact decimal amounts.

#### Scenario: F1 auto-approve
- **GIVEN** all simulated services working and an application date of 28 November 2026 (Maria then has 6 full years as a customer)
- **WHEN** Paolo submits Maria Santos, ₱150,000 over 24 months, income ₱78,000
- **THEN** the decision is `approved` with score 746, grade A, rate 1.20% a month and a monthly repayment of ₱8,050.00, and no reason codes, and the case is `signed` because the disclosure was sent for e-signature automatically on approval

#### Scenario: F2 referral
- **GIVEN** all simulated services working
- **WHEN** Paolo submits Joel Reyes, ₱200,000 over 36 months, income ₱60,000
- **THEN** the status is `referred` with score 610, grade C and reason codes `REF_GREY_ZONE` and `REF_THIN_FILE`

#### Scenario: Knockout decline
- **GIVEN** all simulated services working
- **WHEN** Paolo submits Rosa Villanueva for any valid amount and tenor
- **THEN** the status is `declined` with reason code `KO_SANCTIONS` only (no `REF_BUREAU_UNAVAILABLE`), and the bureau is recorded as unavailable in the decision and no score

#### Scenario: Amount above the auto-approve limit
- **GIVEN** all simulated services working, an application date of 28 November 2026 and the Personal loan's auto-approve limit of ₱300,000
- **WHEN** Paolo submits Maria Santos for ₱350,000 over 36 months with an income of ₱150,000
- **THEN** the status is `referred` with reason code `REF_AMOUNT_ABOVE_AUTO`

#### Scenario: Rule order and bands
- **GIVEN** decision inputs that fail the age knockout, inputs that score below 600, and inputs whose debt-to-income is above 40%
- **WHEN** each is decided against rule set v1
- **THEN** the first is declined with `KO_AGE` and no score, the second is declined with `SC_LOW_SCORE`, and the third is referred with `REF_DTI_ABOVE_CAP`

### Requirement: Acceptance and e-signature
When an application becomes `approved` (an auto-approval on submit, or an approver approving a
recommendation), the system SHALL send its disclosure for the borrower's acceptance and
e-signature automatically through the e-signature port (a simulated service, switchable on
Configuration › Simulated services), with no staff action: by email link to the applicant's email
address, else by SMS link to their mobile number, else for signing in branch. When the service
signs, the application SHALL become `signed` and the agreement SHALL be stored with the exact
disclosure, a hash of it, the envelope id, the audit certificate, the time it was signed, the
channel, address and time it was sent, and no staff sender. The history SHALL record "sent for
e-signature" automatically (no staff actor) with the channel and address, then "signed" by the
borrower (no staff actor) with the envelope id. When the service is down or does not answer within
`ESIGN_TIMEOUT_MS`, the approval SHALL stand: the application SHALL stay `approved` with its
disclosure, and the failed attempt SHALL be recorded in the history. `POST
/applications/:id/signature` (`application.create`) SHALL retry the send for an approved
application, by an optional channel (`email`, `sms`, `in_branch`; an unknown one is 400
`validation` with `channel_invalid`, and one the applicant has no contact for is
`contact_missing`) or the automatic one, recording the officer as the sender; it SHALL answer 503
`esign_unavailable` while the service is down and 409 `not_signable` for an application that is
not `approved`. The same application SHALL never be signed twice.

#### Scenario: F1 accept and e-sign
- **GIVEN** all simulated services working
- **WHEN** Paolo submits Maria's application and it is auto-approved
- **THEN** the application is `signed`, the agreement shows the disclosure Maria signed, the envelope id, the certificate and the time, sent automatically by email to maria.santos@example.test, and the history shows "sent for e-signature" automatically, then "signed" by Maria Santos (borrower)

#### Scenario: Channel recorded
- **GIVEN** Maria has no email address on file, and later neither an email nor a mobile number
- **WHEN** her application is auto-approved each time
- **THEN** the first agreement is sent by SMS link to +63 917 555 0101 and the second is for signing in branch with no address

#### Scenario: E-signature service down
- **GIVEN** the e-signature simulator is in outage
- **WHEN** Maria's application is auto-approved, Paolo retries while it is still down, and retries again once it is back
- **THEN** the application stays `approved` with its disclosure and the failed automatic attempt in the history; the first retry is 503 `esign_unavailable`; the second makes it `signed` with Paolo as the sender

#### Scenario: Channel missing or unusable
- **GIVEN** Maria's approved application whose automatic send failed, and no mobile number on file
- **WHEN** Paolo retries with channel "fax", then with "sms"
- **THEN** the responses are 400 `validation` with `channel_invalid` and `contact_missing` on `channel`, and the application stays `approved`

#### Scenario: Not signable
- **GIVEN** Joel's referred application, and Maria's already signed application
- **WHEN** Paolo retries the send for either
- **THEN** each response is 409 `not_signable`

#### Scenario: Refused signer
- **GIVEN** Maria's approved application whose automatic send failed
- **WHEN** Marco Bautista (loan operations, without `application.create`) retries the send
- **THEN** the response is 403 `forbidden`

### Requirement: Booking pages
The application page SHALL show the next step for the signed-in user: for an approved application
(its automatic send failed), the disclosure, a note that the send did not go through and "Retry
sending" opening a modal with the channel (users with `application.create`); the signed
agreement, the pre-booking checklist (including "Disbursement account on file") and "Request
booking" opening a confirmation with the amount and the borrower's chosen account, masked to its
last four digits and with nothing to type, for a signed application (`booking.create`; without
an account on file the checklist says so and there is no Request booking); "Book and disburse" for a requested booking
(`booking.check`, hidden for the maker, who sees that a second person must check); the failure
reason with "Retry booking" for a failed booking (`booking.check`); and the loan account number
and disbursement reference once booked. Each action SHALL ask for confirmation, and its API
errors SHALL show as a toast. Status badges SHALL cover every status; `booked` is set only after
the disbursement and SHALL read "Disbursed".

#### Scenario: Officer sends for e-signature
- **GIVEN** Paolo on Maria's approved application whose automatic send failed
- **WHEN** he clicks Retry sending and confirms in the modal
- **THEN** the page shows Signed and the agreement

#### Scenario: Maker sees who must check
- **GIVEN** Marco on the application he requested booking for
- **WHEN** the page loads
- **THEN** there is no Book and disburse button and the page says a second person must check the booking

#### Scenario: Booked loan
- **GIVEN** Maria's booked application
- **WHEN** a reader opens it
- **THEN** the page shows Disbursed and, under Loan account instead of Next step, the core loan account number and the disbursement reference

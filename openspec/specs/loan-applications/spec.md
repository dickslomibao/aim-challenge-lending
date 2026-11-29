# loan-applications Specification

## Purpose
Loan applications captured by staff for seeded applicants, decided automatically against the
published rule set, and kept with a reproducible decision record and an activity history.

## Requirements

### Requirement: Seeded applicants
The demo seed SHALL add three synthetic applicants with a name, date of birth, employer and a
synthetic email address and mobile number (for the signing link): Maria
Santos (born 12 May 1990), Joel Reyes (born 20 February 1996) and Rosa Villanueva (born
3 September 1979), with the same IDs the simulated services use, so all three stay within the
age rule (21–65) for the life of the demo. Running the
seed again SHALL change nothing. `GET /applicants` SHALL list them for a user with
`application.create`.

#### Scenario: Applicants for the form
- **GIVEN** a migrated and seeded database
- **WHEN** Paolo Tan (loan officer) requests `GET /applicants`
- **THEN** the response lists Maria Santos, Joel Reyes and Rosa Villanueva with their dates of birth and employers

#### Scenario: Seed is idempotent
- **GIVEN** a seeded database
- **WHEN** the seed runs again
- **THEN** there are still exactly three applicants with the same IDs
### Requirement: Application capture and validation
`POST /applications` SHALL create an application for a seeded applicant against a published
product, with amount, tenor in months, purpose, declared monthly income and the three consents
(credit bureau check, data processing, terms and conditions). It SHALL require
`application.create`. It SHALL reject, with 400 `validation` and a field error per problem: a
missing field, an unknown applicant or product, an amount or tenor outside the published product
version's limits, an income that is not above zero, an amount that is not an exact peso amount
with at most two decimals, and any consent not given. A rejected request SHALL store nothing.

#### Scenario: Valid application
- **GIVEN** Paolo Tan and the Personal loan (₱20,000–₱500,000, 6–36 months)
- **WHEN** he submits Maria Santos, ₱150,000, 24 months, purpose "Home improvement", income ₱78,000, all consents given
- **THEN** the response is 201 with the application, its decision and its status

#### Scenario: Amount and tenor outside the limits
- **GIVEN** Paolo Tan and the Personal loan
- **WHEN** he submits ₱600,000 for 48 months
- **THEN** the response is 400 `validation` with field errors on `amount` (`amount_out_of_range`) and `tenorMonths` (`tenor_out_of_range`), and no application is stored

#### Scenario: Incomplete application
- **GIVEN** Paolo Tan
- **WHEN** he submits without an income and without the terms consent
- **THEN** the response is 400 `validation` with field errors `required` on `monthlyIncome` and `consent_required` on `consents.terms`, and no application is stored

#### Scenario: Other field errors
- **GIVEN** Paolo Tan
- **WHEN** he submits an amount of 150000.555, an income of 0, an unknown applicant id and product code `XX`
- **THEN** the response is 400 `validation` with field errors `amount_invalid` on `amount`, `income_not_positive` on `monthlyIncome`, `applicant_unknown` on `applicantId` and `product_unknown` on `productCode`, and no application is stored

#### Scenario: Refused creator
- **GIVEN** Rina Aquino (approver, without `application.create`)
- **WHEN** she submits a valid application
- **THEN** the response is 403 `forbidden` and no application is stored
### Requirement: Repeated submit
Each submission SHALL carry a submit key chosen by the client. A second submission with the same
key by the same user and the same applicant, product, amount and tenor SHALL return the
application created by the first, with no second application, decision or simulator calls. The
same key with a different applicant, product, amount or tenor SHALL be refused with 409
`submit_key_reused`.

#### Scenario: Double submit
- **GIVEN** Paolo Tan has submitted Maria's application with submit key K
- **WHEN** the same request with key K arrives again
- **THEN** the response is the same application and decision, and Maria still has one application from key K

#### Scenario: Key reused for another request
- **GIVEN** Paolo Tan has submitted Maria's application with submit key K
- **WHEN** he sends key K with Joel Reyes as the applicant
- **THEN** the response is 409 `submit_key_reused` and no application is stored for Joel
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
### Requirement: Unavailable services go to manual review
If the credit bureau, KYC and AML check, or core customer profile fails or does not answer within
the decision deadline, the application SHALL NOT be declined or approved for that reason: knockout
rules whose data is available still apply, and otherwise the application SHALL be `referred` for
manual review with `REF_BUREAU_UNAVAILABLE`, `REF_KYC_UNAVAILABLE` or `REF_CORE_UNAVAILABLE` for
each service that was unavailable, and no score.

#### Scenario: Bureau outage
- **GIVEN** the bureau simulator in outage mode
- **WHEN** Paolo submits Maria Santos, ₱150,000 over 24 months
- **THEN** the status is `referred` with reason code `REF_BUREAU_UNAVAILABLE` and no score, not `declined`

#### Scenario: KYC timeout
- **GIVEN** the KYC and AML simulator in timeout mode
- **WHEN** Paolo submits Joel Reyes
- **THEN** after the decision deadline the status is `referred` with reason code `REF_KYC_UNAVAILABLE`

#### Scenario: Known knockout still declines
- **GIVEN** the bureau simulator in outage mode and KYC and AML working
- **WHEN** Paolo submits Rosa Villanueva
- **THEN** the status is `declined` with reason code `KO_SANCTIONS`
### Requirement: Reproducible decision record
Each decision SHALL be stored with the application in one consistent write: every input it used
(application values, applicant age on the application date, bureau report, KYC and AML result,
customer profile, derived values such as debt-to-income), the rule set version, each rule's
result, the score lines, score, grade, band, outcome and reason codes, and which services were
unavailable. Deciding the stored inputs again against the same rule set version SHALL give the
same outcome, score, grade and reason codes.

#### Scenario: Same decision again
- **GIVEN** the stored decisions for Maria, Joel and Rosa
- **WHEN** each decision's stored inputs are decided again against rule set v1
- **THEN** each outcome, score, grade and list of reason codes equals the stored one

#### Scenario: Record names its version and inputs
- **GIVEN** Maria's approved application
- **WHEN** a user with `application.view` reads it
- **THEN** the decision shows rule set version 1, the bureau report, KYC and AML result and customer profile it used, debt-to-income 20.19%, and each rule as passed
### Requirement: Viewing applications
`GET /applications` SHALL list the bank's applications, newest first, with applicant, product,
amount, tenor, status and submission time. `GET /applications/:id` SHALL return one application
with its decision and its activity history. Both SHALL require `application.view`, held by the
loan officer, approver, loan operations and loan operations supervisor roles. Errors SHALL be RFC
9457 problem details: 401 without a session, 403 without the permission, 404 for an unknown or
malformed id. The loan officer role SHALL also hold `products.view`, so the New application form
can read the published product's limits.

#### Scenario: Readers
- **GIVEN** an application by Paolo
- **WHEN** Paolo, Rina Aquino (approver) and Marco Bautista (loan operations) each request it
- **THEN** each gets 200 with the same application and decision

#### Scenario: Refused reader
- **GIVEN** Leo Santiago (tenant administrator, without `application.view`)
- **WHEN** he requests `GET /applications`
- **THEN** the response is 403 `forbidden`

#### Scenario: No session
- **GIVEN** no session token
- **WHEN** `GET /applications` and `POST /applications` are requested
- **THEN** both answer 401 `unauthenticated`

#### Scenario: Unknown application
- **GIVEN** Paolo
- **WHEN** he requests an application id that does not exist, and one that is not a UUID
- **THEN** both answer 404 `not_found`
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
### Requirement: Application pages
The backoffice SHALL show, at My work › Applications in the sidebar (there is no separate
Applications section): a list of applications (status as a coloured badge, applicant, product,
amount, tenor, submitted time; each row opens the application) with a New application button
for users with `application.create`; a New application form in a side sheet over the current page,
opened in place from that button or the sidebar's New application shortcut on any page (the
shortcut is hidden without `application.create`; old `/applications/new` links open it on the
list), which closes on Cancel without navigating; and an application page with the request, the decision (outcome, score,
grade, rate and repayment when approved, reason codes with their staff wording, rule results,
inputs used, rule set version) and the activity history. The application page SHALL lead with
the amount, tenor, monthly repayment and score, then the next step, and keep the rest behind
Summary, Decision details and History tabs, plus a Repayment schedule tab once the loan is
booked. The form SHALL check limits and
required fields before sending, show the API's field errors on the fields, ask for confirmation
before submitting, and only then close the sheet, go to the refreshed Applications list and confirm
the new case's reference and decision in a toast. A user without the needed permission SHALL
see a no-access state and nothing SHALL be loaded.

#### Scenario: Applications in My work
- **GIVEN** Paolo signed in
- **WHEN** he opens My work › Applications in the sidebar
- **THEN** the applications list opens with a New application button, and the button opens the form in a side sheet over the list

#### Scenario: Submit from the form
- **GIVEN** Paolo on New application
- **WHEN** he fills in Maria Santos, ₱150,000, 24 months, purpose, income ₱78,000, ticks the consents, submits and confirms
- **THEN** the sheet closes, the list shows the new application as Approved, and a toast says "APP-… submitted: Approved"; opening it shows score 746, grade A and the monthly repayment

#### Scenario: Errors on the fields
- **GIVEN** Paolo on New application
- **WHEN** he enters ₱600,000 and submits
- **THEN** the amount field shows the product's range and nothing is sent

#### Scenario: Referred case shows its reasons
- **GIVEN** Joel's referred application
- **WHEN** a reader opens it
- **THEN** the page shows Referred with `REF_GREY_ZONE` and `REF_THIN_FILE` and their staff wording, the score lines and each rule's result

#### Scenario: Manual review is clear
- **GIVEN** an application referred because the bureau was down
- **WHEN** a reader opens it
- **THEN** the page says it needs manual review because the credit bureau was unavailable, and shows no score

#### Scenario: No access
- **GIVEN** Leo Santiago without `application.view`
- **WHEN** he opens Applications
- **THEN** a no-access message is shown and no application is requested

#### Scenario: Status survives a refresh
- **GIVEN** Paolo has submitted Joel's application
- **WHEN** he reloads its page or opens it again from the list
- **THEN** it shows the same status, decision and history

### Requirement: Translatable text
All text on the application pages SHALL come from the message catalog.

#### Scenario: Labels from messages
- **GIVEN** the English catalog
- **WHEN** the application pages render
- **THEN** titles, field labels, statuses and history entries match the catalog entries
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
### Requirement: Booking survives a core failure
Booking SHALL be idempotent (LND-BKG-004): each booking has one key, sent with every core call,
so retries never open a second loan account or disburse twice. When core banking is down or does
not answer within `CORE_TIMEOUT_MS`, the release SHALL answer 503 `core_unavailable`, the
application SHALL become `booking_failed` with the reason shown on the application page
(LND-BKG-005), and a checker SHALL be able to release it again.

#### Scenario: Core timeout then retry
- **GIVEN** core banking times out after opening the account for Maria's booking
- **WHEN** Lara releases the booking, gets 503 `core_unavailable`, core recovers, and she releases it again
- **THEN** the application is `booked` with the same loan account number core opened the first time, and core holds one account and one disbursement for that booking

#### Scenario: Core outage is visible
- **GIVEN** the core booking simulator is in outage
- **WHEN** Lara releases Maria's booking
- **THEN** the application is `booking_failed` and its page shows that core banking was unavailable, with a retry action for checkers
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
### Requirement: Closing and booking work lists
`GET /applications` SHALL accept an optional `status` filter (comma-separated statuses; an
unknown one is 400 `validation` with `status_invalid`) and SHALL return each row's booking
summary (status, disbursement account, maker and checker names, core account number,
disbursement reference, failure reason, booked time). The backoffice SHALL show loan operations'
work under Closing and booking: **Booking** (signed and booking-requested cases, with the next
action and who may take it), **Disbursements** (disbursed loans with loan account, disbursement
reference and destination account) and **Booking exceptions** (failed bookings with the reason
and whether opening the account or the disbursement failed). Rows SHALL open the application,
where the action is taken. Each list SHALL require `application.view`.

#### Scenario: Booking queue
- **GIVEN** one signed case and one with booking requested by Marco
- **WHEN** Marco opens Closing and booking › Booking
- **THEN** both are listed, the signed one with "Request booking" and the other with "Book and disburse" by a checker other than Marco, and approved, referred and booked cases are not listed

#### Scenario: Disbursements list
- **GIVEN** Maria's booked loan
- **WHEN** Lara opens Disbursements
- **THEN** it shows the loan account number, disbursement reference and the account the money went to

#### Scenario: Booking exceptions list
- **GIVEN** a booking that failed on a core timeout before the account was opened
- **WHEN** Lara opens Booking exceptions and selects it
- **THEN** it shows "Core banking did not answer" while opening the loan account, maker and checker, and the application opens for a retry

#### Scenario: Unknown status filter
- **GIVEN** Marco
- **WHEN** he requests `GET /applications?status=booked,shipped`
- **THEN** the response is 400 `validation` with `status_invalid` on `status`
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

### Requirement: Paged application list
`GET /applications` (`application.view`) with `page` or `pageSize` SHALL return one page of the
caller's bank's applications, newest first, with the total. Without `page` and `pageSize` it SHALL
return the full list as before. An invalid page or page size SHALL be 400 `validation`
(`page_invalid`, `page_size_invalid`).

#### Scenario: Full list without paging
- **GIVEN** three applications
- **WHEN** the list is asked for without `page` or `pageSize`
- **THEN** all three come back as before

### Requirement: Application list filters
The paged list SHALL filter by `status` (one or more), `q` (reference or applicant name,
case-insensitive), `product` (code), `from` / `to` (submission day in the bank's time zone,
inclusive) and `limit` (`within` or `above` the caller's authority limit, on the recommended
amount or, without one (a decline), the requested amount). Invalid values SHALL be 400 `validation` (`status_invalid`,
`date_invalid`, `limit_invalid`).

#### Scenario: Search, filter and page
- **GIVEN** Maria, Joel and Rosa's applications
- **WHEN** Rina asks for `q=joel`, page 1 of 10
- **THEN** only Joel's applications come back, with their total

#### Scenario: Above the approver's limit
- **GIVEN** Joel's ₱120,000 counter-offer awaiting approval and a ₱80,000 one
- **WHEN** Ben (₱100,000 limit) asks for awaiting approval with `limit=above`
- **THEN** only Joel's ₱120,000 case comes back

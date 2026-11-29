## MODIFIED Requirements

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

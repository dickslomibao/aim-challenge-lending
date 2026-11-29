# audit-log Specification

## Purpose
An append-only, tamper-evident record of every user, system and configuration action in a bank's
tenant, so compliance can search who did what, to which record, and when.

## Requirements

### Requirement: Application steps are audited
Every application step recorded in a case's history (submitted, decided, information requested
and received, recommended, approval decisions, sent for e-signature, signed, signature failed,
booking requested, booked, booking failed) SHALL also be written as an audit event with the
actor (or the system), the action, the application reference and the time, in the same
transaction as the step.

#### Scenario: F1 steps in the audit log
- **GIVEN** Paolo submits Maria's application, which is approved, signed, requested by Marco and booked by Lara
- **WHEN** the audit log is read
- **THEN** it lists, newest first, booked by Lara Gomez, booking requested by Marco Bautista, signed, sent for e-signature by the system, decided by the system and submitted by Paolo Tan, each naming the application's reference

#### Scenario: A refused action leaves no event
- **GIVEN** Ben Ocampo, whose limit is below Joel's ₱120,000 recommendation
- **WHEN** he tries to approve it and is refused with 403 `authority_exceeded`
- **THEN** no audit event is written for the attempt

### Requirement: Configuration and sign-ins are audited
User changes (invited; name, email, role, authority limit or status changed), simulated service
switches and sign-ins (successful, or refused for an existing account because of a wrong password
or a deactivated account) SHALL be written as audit events with the actor, the record and the
time; changes SHALL carry the values before and after. Refused sign-ins for unknown emails are
not recorded.

#### Scenario: Limit change with before and after
- **GIVEN** Ben Ocampo's limit is ₱100,000
- **WHEN** Leo Santiago raises it to ₱150,000
- **THEN** an audit event by Leo names Ben Ocampo with the limit before ₱100,000 and after ₱150,000

#### Scenario: Simulator switch
- **GIVEN** the bureau is Working
- **WHEN** Leo sets it to Outage
- **THEN** an audit event by Leo names the credit bureau with the mode before `ok` and after `outage`

#### Scenario: Sign-ins
- **GIVEN** Paolo Tan's account
- **WHEN** he signs in once with a wrong password and then correctly
- **THEN** the log shows a refused sign-in (wrong password) and a successful sign-in for Paolo Tan

### Requirement: Every action is audited
Every API endpoint that changes data or access, and every sign-in, SHALL write an audit event when
it succeeds. A check SHALL list the API's write endpoints and fail when one is not audited, so a
new endpoint cannot ship without its audit event.

#### Scenario: No unaudited write endpoint
- **GIVEN** the API's write endpoints (POST, PATCH, PUT, DELETE)
- **WHEN** each is called successfully by a user allowed to
- **THEN** each writes at least one audit event naming that user and the record, and the check reports no endpoint without one

### Requirement: Append-only audit events
Audit events SHALL never be changed or removed: the API SHALL offer no way to edit or delete them,
and the database SHALL refuse any update or delete of an audit event.

#### Scenario: Changing an event is refused
- **GIVEN** an audit event
- **WHEN** anyone tries to update or delete it directly in the database
- **THEN** the database refuses and the event is unchanged

### Requirement: Tamper-evident chain
Each bank's audit events SHALL carry a sequence number without gaps and a hash over their content
and the previous event's hash. `GET /audit-events/verify` (`audit.view`) SHALL recompute the chain
and answer whether it is intact, how many events it covers and, if not, the first event that does
not match.

#### Scenario: Chain verified
- **GIVEN** the F1 steps and a limit change were audited
- **WHEN** compliance verifies the chain
- **THEN** the answer is intact, covering every event

#### Scenario: Tampering detected
- **GIVEN** an event's detail was altered outside the app, bypassing the refusal rule
- **WHEN** compliance verifies the chain
- **THEN** the answer is not intact and names that event's sequence number

### Requirement: Searching the audit log
`GET /audit-events` (`audit.view`) SHALL return the caller's bank's events newest first, one page
at a time with the total number of matching events, filtered by category (application, user,
simulator, sign-in), by text in the actor, record or action, and by date range. Other banks'
events SHALL never be returned. Without `audit.view` the response SHALL be 403 `forbidden`.

#### Scenario: Filter and search
- **GIVEN** application, user and sign-in events
- **WHEN** compliance asks for category user and text "Ben"
- **THEN** only user changes naming Ben Ocampo are returned, newest first

#### Scenario: Paging
- **GIVEN** 60 audit events
- **WHEN** page 1 and page 2 are read with 50 per page
- **THEN** they hold 50 and 10 events, with no event twice, and both report a total of 60

#### Scenario: Refused caller
- **GIVEN** Paolo Tan, without `audit.view`
- **WHEN** he calls `GET /audit-events`
- **THEN** the response is 403 `forbidden`

### Requirement: Audit log page
Compliance › Audit log SHALL list events with time, who, action, record and details (before →
after for changes); application references SHALL open the case for users with
`application.view` and be plain text otherwise; search, category and date filters, the
pagination bar of the work lists (pages read from the server) and the chain status. Users without
`audit.view` SHALL see a no-access message and nothing is loaded.

#### Scenario: Compliance reads the log
- **GIVEN** Diane Yu after Leo raised Ben's limit to ₱150,000
- **WHEN** she opens Compliance › Audit log
- **THEN** the newest row shows Leo Santiago changed Ben Ocampo's limit from ₱100,000 to ₱150,000, and the page says the chain is verified

#### Scenario: Paging the log
- **GIVEN** 60 audit events and 50 rows per page
- **WHEN** Diane moves to the next page
- **THEN** page 2 is requested from the server and the bar shows "51–60 of 60" and "Page 2 of 2"

#### Scenario: No access
- **GIVEN** Paolo Tan, without `audit.view`
- **WHEN** he opens Compliance › Audit log
- **THEN** he sees the no-access message and no events are requested

### Requirement: Compliance access
The permission catalog SHALL include `audit.view`. A seeded Compliance / audit role SHALL hold
`audit.view` and only view permissions, with a seeded user Diane Yu in it, listed in the sign-in
dropdown; the tenant administrator role SHALL also hold `audit.view`.

#### Scenario: Who can read the log
- **GIVEN** the seeded staff
- **WHEN** Diane Yu, Leo Santiago and Paolo Tan call `GET /audit-events`
- **THEN** Diane and Leo get 200 and Paolo gets 403; Diane cannot change users (403 on `POST /users`)

### Requirement: Audit log page parameters
`GET /audit-events` SHALL take `page` (from 1) and `pageSize` (10, 20, 30 or 50; 50 by default). An
invalid page or page size SHALL be 400 `validation` with `page_invalid` or `page_size_invalid`.

#### Scenario: Invalid paging
- **GIVEN** Diane Yu, with `audit.view`
- **WHEN** she asks for page 0, and for 25 per page
- **THEN** the first is 400 with `page_invalid` on `page`, the second 400 with `page_size_invalid` on `pageSize`

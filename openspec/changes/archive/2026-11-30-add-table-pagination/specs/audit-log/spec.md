## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Audit log page parameters
`GET /audit-events` SHALL take `page` (from 1) and `pageSize` (10, 20, 30 or 50; 50 by default). An
invalid page or page size SHALL be 400 `validation` with `page_invalid` or `page_size_invalid`.

#### Scenario: Invalid paging
- **GIVEN** Diane Yu, with `audit.view`
- **WHEN** she asks for page 0, and for 25 per page
- **THEN** the first is 400 with `page_invalid` on `page`, the second 400 with `page_size_invalid` on `pageSize`

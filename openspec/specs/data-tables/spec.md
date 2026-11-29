# data-tables Specification

## Purpose
How the backoffice's work lists page, search and filter: Applications, Work queues, Approvals,
Booking, Disbursements, Booking exceptions, Users, Products, the funnel's stalled-cases list and
the audit log. Dashboard widgets and small reference tables are not work lists.

## Requirements

### Requirement: Pagination bar
Every work list SHALL show a pagination bar under the table: the rows shown and the total
("1–10 of 68"), rows per page (10, 20, 30 or 50; 10 by default), the page and the number of pages
("Page 1 of 7"), and buttons to the first, previous, next and last page, disabled where they lead
nowhere.

#### Scenario: Paging Applications
- **GIVEN** 68 applications
- **WHEN** Paolo opens Applications and moves to the next page
- **THEN** he sees rows 11–20, "11–20 of 68" and "Page 2 of 7", with previous and first enabled

#### Scenario: Rows per page
- **GIVEN** 68 applications, on page 3
- **WHEN** Paolo picks 50 rows per page
- **THEN** he sees rows 1–50 and "Page 1 of 2"

### Requirement: Search and filters
Every work list SHALL have, inside its table card and in one row on wide screens, a search box and
the filters that fit it. The search matches the list's identifying text (reference or applicant;
name or email for Users; code or name for Products), case-insensitive.

#### Scenario: Search narrows the list
- **GIVEN** applications for Maria, Joel and Rosa
- **WHEN** Paolo searches "joel"
- **THEN** only Joel's applications show, and the count reflects them

#### Scenario: Filter by status
- **GIVEN** applications in several statuses
- **WHEN** Paolo filters by Declined
- **THEN** only declined applications show

### Requirement: Filters per list
Applications SHALL filter by status, product and a From / To submitted date; each closing list
(Work queues, Approvals, Booking, Disbursements, Booking exceptions) by a From / To submitted date,
by status when it holds more than one, and Approvals within or above the user's limit; Users by
role and status. Submitted dates compare the bank's calendar day, inclusive.

#### Scenario: Submitted between two dates
- **GIVEN** applications submitted on 28, 29 and 30 November (Manila time)
- **WHEN** Paolo sets From 29 November and To 29 November
- **THEN** only the applications submitted on 29 November show

### Requirement: Back to page 1 and no matches
Changing the search, a filter or the rows per page SHALL return to the first page. When nothing
matches, the list SHALL say so and offer to clear the search and filters. A list with no rows at
all SHALL still show its search, filters and pagination bar, with its own message in the table.

#### Scenario: Search from a later page
- **GIVEN** Paolo on page 3 of Applications
- **WHEN** he types a search
- **THEN** the list shows page 1 of the matches

#### Scenario: Empty list
- **GIVEN** no referred cases
- **WHEN** Paolo opens Work queues
- **THEN** the table shows the list's empty message, with the search box and the pagination bar at "0–0 of 0"

#### Scenario: Nothing matches
- **GIVEN** Paolo searches a name no applicant has
- **WHEN** the list updates
- **THEN** it says nothing matches and Clear filters shows every application again

### Requirement: Server paging
Applications, the closing lists, Users and the audit log SHALL ask the server for one page at a
time with the search, filters and dates, and show the server's total; the browser SHALL NOT load
every row to page them.

#### Scenario: Next page from the server
- **GIVEN** 68 applications
- **WHEN** Paolo moves to page 2 of Applications
- **THEN** the backoffice requests page 2 of 10 rows and shows "11–20 of 68"

### Requirement: View in the URL
Each work list SHALL keep its search, filters, dates, page and page size in the address, so a
reload, back and forward, or a shared link opens the same view.

#### Scenario: Reload keeps the view
- **GIVEN** Paolo on Applications with "joel", status Referred and page 2
- **WHEN** he reloads the page
- **THEN** the address holds `q=joel&status=referred&page=2` and the same rows show


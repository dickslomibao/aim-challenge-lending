## ADDED Requirements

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

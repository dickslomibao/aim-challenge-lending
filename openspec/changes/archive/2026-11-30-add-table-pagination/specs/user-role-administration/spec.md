## ADDED Requirements

### Requirement: Paged users list
`GET /users` (`users.view`) with `page` or `pageSize` SHALL return one page of the bank's users with
the total, filtered by `q` (name or email, case-insensitive), `role` and `status`. Without `page`
and `pageSize` it SHALL return every user as before. Invalid values SHALL be 400 `validation`
(`page_invalid`, `page_size_invalid`, `role_invalid`, `status_invalid`).

#### Scenario: Users by role and search
- **GIVEN** the seeded staff
- **WHEN** Leo asks for role approver, page 1 of 10
- **THEN** Ben and Rina come back with a total of 2

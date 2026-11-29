## MODIFIED Requirements

### Requirement: Current user
`GET /me` SHALL return the caller's id, name, email, role and permission keys, and their current
authority limit as a decimal string (null when they have none).

#### Scenario: Tenant administrator
- **GIVEN** Leo Santiago is signed in
- **WHEN** he calls `GET /me`
- **THEN** the response lists his role `tenantAdmin` and includes `users.manage`

#### Scenario: Approver's limit
- **GIVEN** Ben Ocampo (approver) is signed in
- **WHEN** he calls `GET /me`
- **THEN** the response includes `application.approve` and the authority limit "100000.00", and Paolo Tan's `GET /me` has a null limit

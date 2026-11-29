# staff-identity Specification

## Purpose
TBD - created by archiving change add-staff-access. Update Purpose after archive.

## Requirements

### Requirement: Password sign-in
Staff SHALL sign in with email and password. The API SHALL store only a salted password hash,
SHALL return a signed session token on success, and SHALL limit sign-in attempts.

#### Scenario: Seeded user signs in with the default password
- **GIVEN** Leo Santiago is a seeded active user
- **WHEN** he signs in with leo.santiago@whitebank.test and 12345678
- **THEN** the API returns a session token and his profile with role `tenantAdmin`

#### Scenario: Wrong password
- **GIVEN** an existing user
- **WHEN** sign-in uses a wrong password, or an email that does not exist
- **THEN** the API responds 401 with code `invalid_credentials`, without saying which part was wrong

#### Scenario: Inactive user
- **GIVEN** a user whose status is inactive
- **WHEN** they sign in with the right password
- **THEN** the API responds 401 with code `user_inactive`

#### Scenario: Invited user gets the default password
- **GIVEN** Leo Santiago invites Ana Cruz
- **WHEN** Ana signs in with ana.cruz@whitebank.test and 12345678
- **THEN** the sign-in succeeds
### Requirement: Session on every request
Protected endpoints SHALL require a valid, unexpired session token (`Authorization: Bearer`),
and SHALL reject the request when the token is missing, invalid or expired, or the user is
inactive.

#### Scenario: Missing token
- **GIVEN** a request to a protected endpoint without a token
- **WHEN** the API handles it
- **THEN** it responds 401 with a problem details body whose code is `unauthenticated`

#### Scenario: User deactivated after sign-in
- **GIVEN** Paolo Tan signed in and was then deactivated
- **WHEN** he calls any protected endpoint with his token
- **THEN** the API responds 401 with code `user_inactive`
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
### Requirement: Sign-in and sign-out in the backoffice
The backoffice SHALL send visitors without a valid session to a sign-in page. In demo mode
(default) the visitor chooses a seeded account from a dropdown; with `DEMO_LOGIN=off` they type
a work email instead. Both enter a password. The page SHALL show form errors for failed sign-ins
and SHALL let a signed-in user sign out from the user menu.

#### Scenario: Not signed in
- **GIVEN** a visitor without a session
- **WHEN** they open any staff page
- **THEN** they are sent to the sign-in page

#### Scenario: Choose an account
- **GIVEN** the sign-in page
- **WHEN** the visitor picks Leo Santiago from the account dropdown and enters 12345678
- **THEN** they are signed in as Leo Santiago and see the dashboard

#### Scenario: Test login indicator
- **GIVEN** demo mode is on (the default; `DEMO_LOGIN=off` turns it off)
- **WHEN** the sign-in page is shown
- **THEN** a short line under the form says "Test login: every account uses the password 12345678"; with demo mode off, the line and the password are not shown

#### Scenario: Email sign-in when demo mode is off
- **GIVEN** `DEMO_LOGIN=off`
- **WHEN** the sign-in page is shown
- **THEN** it has a work email field instead of the account dropdown, no test-login line, and signing in with rina.aquino@whitebank.test and her password works

#### Scenario: Failed sign-in
- **GIVEN** the sign-in page with an account chosen
- **WHEN** the visitor submits a wrong password
- **THEN** the form says the email or password is incorrect and stays on the page

#### Scenario: Sign out
- **GIVEN** Leo Santiago is signed in
- **WHEN** he chooses Sign out in the user menu
- **THEN** his session ends and the sign-in page is shown

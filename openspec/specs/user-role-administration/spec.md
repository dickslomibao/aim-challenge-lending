# user-role-administration Specification

## Purpose
TBD - created by archiving change add-staff-access. Update Purpose after archive.

## Requirements

### Requirement: Users and roles page
The backoffice SHALL provide a Users and roles page under Configuration with three tabs,
Users, Roles and Permissions, showing Users first. The Invite user action SHALL be shown only
to callers with `users.manage`.

#### Scenario: Open the page from the sidebar
- **GIVEN** a staff user with `users.view` and `users.manage`
- **WHEN** they choose Configuration › Users and roles
- **THEN** the page shows the title, a short description, an Invite user action, and the Users tab selected

#### Scenario: Switch to roles
- **GIVEN** the Users and roles page is open
- **WHEN** the user selects the Roles tab
- **THEN** the roles view replaces the users list without leaving the page
### Requirement: Users list
The Users tab SHALL list staff users with name, email, role, approval limit and status,
and SHALL let the user search by name or email and filter by role.

#### Scenario: Approval limit shown only for approvers
- **GIVEN** Rina Aquino is an approver with a ₱1,000,000 limit and Paolo Tan is a loan officer
- **WHEN** the users list is shown
- **THEN** Rina's row shows ₱1,000,000 and Paolo's row shows no limit

#### Scenario: Search by name or email
- **GIVEN** the users list is shown
- **WHEN** the user types "rina" in the search box
- **THEN** only users whose name or email contains "rina" (case-insensitive) are listed

#### Scenario: Filter by role
- **GIVEN** the users list is shown
- **WHEN** the user filters by the Approver role
- **THEN** only approvers are listed

#### Scenario: No matches
- **GIVEN** the users list is shown
- **WHEN** the search and filter match no user
- **THEN** an empty state explains that no users match and offers to clear the filters
### Requirement: User form
The page SHALL provide one side panel form to invite a user or edit an existing one, with
validation of name, email, role and approval limit.

#### Scenario: Edit an existing user
- **GIVEN** the users list is shown
- **WHEN** the user selects Ben Ocampo's row
- **THEN** a side panel opens with Ben's details filled in

#### Scenario: Approver requires a limit
- **GIVEN** the form has role Approver
- **WHEN** the approval limit is empty, zero, or above ₱10,000,000 and the user saves
- **THEN** the form shows an approval limit error and does not submit

#### Scenario: Other roles have no limit
- **GIVEN** the form has a role other than Approver
- **WHEN** the form is shown
- **THEN** the approval limit field is hidden and not submitted

#### Scenario: Invalid name or email
- **GIVEN** the invite form is open
- **WHEN** the name is empty or the email is not a valid address and the user saves
- **THEN** the form shows the matching field error and does not submit
### Requirement: Roles overview
The Roles tab SHALL show one card per role with a plain-language description, the number of
users in it, and the titles of its permissions each marked View or Manage; approver cards SHALL
show the approval limits in use.

#### Scenario: Approver card shows limits
- **GIVEN** approvers with limits ₱100,000 and ₱1,000,000
- **WHEN** the Roles tab is shown
- **THEN** the Approver card lists both limits and a user count of 2

#### Scenario: Role card shows permission levels
- **GIVEN** the tenant administrator role holds View users and Manage users
- **WHEN** the Roles tab is shown
- **THEN** the Tenant administrator card lists View users marked View and Manage users marked Manage
### Requirement: Permissions overview
The Permissions tab SHALL list every permission in the catalog, grouped by area, with its
title, description, key and level. It SHALL NOT repeat which roles hold each permission (the
Roles tab shows that) and SHALL offer no way to edit the catalog.

#### Scenario: Read-only catalog
- **GIVEN** the Permissions tab is open
- **WHEN** the catalog is shown
- **THEN** every permission appears once with its title, key and level, there are no role columns, the tab has no controls, and a note says the catalog cannot be edited
### Requirement: Translatable text
All text on the page SHALL come from the locale messages.

#### Scenario: English by default
- **GIVEN** no locale is chosen
- **WHEN** the page renders
- **THEN** all labels are the English messages from messages/en.json
### Requirement: Persisted users, roles and permissions
Users, roles, permissions and authority limits SHALL be read from and written to the database.

#### Scenario: Invite persists
- **GIVEN** Leo Santiago invites "Ana Cruz" as a loan officer
- **WHEN** the users list is loaded again
- **THEN** Ana Cruz is listed as an active loan officer
### Requirement: Permission-checked endpoints
Reading users SHALL require `users.view`, changing users SHALL require `users.manage`, reading
roles SHALL require `roles.view` and reading the catalog SHALL require `permissions.view`.
The API SHALL check permission keys, never role names.

#### Scenario: Loan officer cannot list users
- **GIVEN** Paolo Tan, a loan officer without `users.view`
- **WHEN** he calls `GET /users`
- **THEN** the API responds 403 with code `forbidden`

#### Scenario: Approver cannot invite
- **GIVEN** Rina Aquino, an approver without `users.manage`
- **WHEN** she calls `POST /users`
- **THEN** the API responds 403 and no user is created
### Requirement: Server-side user rules
The API SHALL validate invites and edits: name and valid email required, email unique in the
tenant, approvers need a limit from ₱1 to ₱10,000,000, other roles have none.

#### Scenario: Duplicate email
- **GIVEN** a user with email rina.aquino@whitebank.test exists
- **WHEN** an invite uses the same email in any letter case
- **THEN** the API responds 409 with code `email_taken`

#### Scenario: Approver without limit
- **GIVEN** an invite with role approver and no limit
- **WHEN** it is submitted
- **THEN** the API responds 400 with code `validation` and an error on `approvalLimit`
### Requirement: Authority limit history
Changing an approver's limit SHALL close the current limit and create a new current one;
the users list SHALL show only the current limit.

#### Scenario: Raise Rina's limit
- **GIVEN** Rina Aquino's current limit is ₱1,000,000
- **WHEN** it is changed to ₱1,500,000
- **THEN** the previous limit row has an end time, a new row is current, and the list shows ₱1,500,000
### Requirement: Safe deactivation
Users SHALL NOT be able to deactivate themselves, and the last active user holding
`users.manage` SHALL NOT be deactivated or moved to a role without it.

#### Scenario: Deactivate yourself
- **GIVEN** Leo Santiago is signed in
- **WHEN** he deactivates himself
- **THEN** the API responds 409 with code `self_deactivation`

#### Scenario: Last administrator
- **GIVEN** Leo Santiago is the only active user with `users.manage`
- **WHEN** another request tries to change his role to loan officer
- **THEN** the API responds 409 with code `last_admin`
### Requirement: Permission-aware screen
The Users and roles screen SHALL show actions only when the caller may take them and SHALL
report the real outcome of each change.

#### Scenario: Read-only viewer
- **GIVEN** a caller with `users.view` but not `users.manage`
- **WHEN** the page is shown
- **THEN** Invite user and row actions are not shown

#### Scenario: No access
- **GIVEN** a caller without `users.view`
- **WHEN** they open Users and roles
- **THEN** the page says they do not have access instead of showing data

#### Scenario: Successful change
- **GIVEN** Leo Santiago edits Ben Ocampo's limit to ₱150,000
- **WHEN** he saves
- **THEN** a success message appears, the panel closes and the list shows ₱150,000

#### Scenario: Rejected change
- **GIVEN** the API rejects a save (for example email already used)
- **WHEN** the response arrives
- **THEN** the form shows the matching error and the list is unchanged
### Requirement: Approval limit input
The approval limit field on the user form SHALL show the peso sign (₱) before the number and
SHALL accept only digits and one decimal point: other characters SHALL be dropped as they are
typed, thousands separators SHALL be added, at most two decimals SHALL be kept, and the limit
SHALL be sent as a decimal string.

#### Scenario: Letters never reach the approval limit
- **GIVEN** the tenant administrator editing Ben Ocampo
- **WHEN** they clear the approval limit and type "15o,000x"
- **THEN** the field shows ₱ and "15,000", and the saved limit is "15000"

### Requirement: Paged users list
`GET /users` (`users.view`) with `page` or `pageSize` SHALL return one page of the bank's users with
the total, filtered by `q` (name or email, case-insensitive), `role` and `status`. Without `page`
and `pageSize` it SHALL return every user as before. Invalid values SHALL be 400 `validation`
(`page_invalid`, `page_size_invalid`, `role_invalid`, `status_invalid`).

#### Scenario: Users by role and search
- **GIVEN** the seeded staff
- **WHEN** Leo asks for role approver, page 1 of 10
- **THEN** Ben and Rina come back with a total of 2

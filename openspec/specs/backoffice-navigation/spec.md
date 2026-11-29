# backoffice-navigation Specification

## Purpose
The backoffice sidebar: which links, sections, groups and shortcuts each signed-in user sees.
Showing or hiding a link is UX only; every page and API call checks access itself.

## Requirements

### Requirement: Links follow permissions
The sidebar SHALL show a link only to users who hold the permission its page needs to show
content. A section with no link shown SHALL be hidden, and a group with no section shown.
Dashboard SHALL always be shown.

#### Scenario: Loan officer
- **GIVEN** Paolo Tan, loan officer, with `application.view` and `products.view` only among the link permissions
- **WHEN** the sidebar loads
- **THEN** he sees Dashboard, the Operations group (My work, Closing) and Configuration › Products only, and no Oversight group

#### Scenario: Tenant admin
- **GIVEN** Leo Santiago, tenant admin, without `application.view`
- **WHEN** the sidebar loads
- **THEN** he sees Dashboard, Reports, Compliance and Configuration (Products, Decisioning, Users and roles, Simulated services), and no Operations group

### Requirement: Link permissions
Applications, Work queues, Approvals, Booking, Disbursements and Booking exceptions SHALL need
`application.view`; Origination funnel `reports.view`; Audit log `audit.view`; Products
`products.view`; Decisioning `decisioning.view`; Users and roles `users.view`; Simulated services
`simulators.manage`.

#### Scenario: Operations staff
- **GIVEN** Marco Bautista, operations maker, with `application.view` and `booking.create`
- **WHEN** the sidebar loads
- **THEN** he sees the Operations group and no Oversight or Administration group

### Requirement: No links to unbuilt screens
The sidebar SHALL NOT list Approval matrix or Tenant settings, which this release does not build.

#### Scenario: Configuration links
- **GIVEN** Leo Santiago
- **WHEN** he opens the Configuration section
- **THEN** it lists Products, Decisioning, Users and roles and Simulated services, and neither Approval matrix nor Tenant settings

### Requirement: Shortcuts follow permissions
The shortcuts SHALL be shown only to users who can use them: New application needs
`application.create`, My queue `referral.review`, Pending approvals `application.approve`. The
shortcuts group SHALL be hidden when none is shown.

#### Scenario: Approver shortcuts
- **GIVEN** Rina Aquino, approver, without `application.create`
- **WHEN** the sidebar loads
- **THEN** she sees My queue and Pending approvals, and not New application

#### Scenario: No shortcuts
- **GIVEN** Leo Santiago, who holds none of those permissions
- **WHEN** the sidebar loads
- **THEN** the shortcuts group is not shown

### Requirement: Breadcrumbs
The shell's top bar SHALL show where the current page sits in the navigation: Dashboard on the
home page; the section and the page for a menu page; and for a page under a menu page (a case, a
product) the section, the menu page as a link back to it, and Details.

#### Scenario: Menu page
- **GIVEN** Leo on Configuration › Users and roles
- **WHEN** the page loads
- **THEN** the top bar shows "Configuration › Users and roles", with no link

#### Scenario: A case
- **GIVEN** Rina on Joel's case page
- **WHEN** the page loads
- **THEN** the top bar shows "My work › Applications › Details", and Applications links back to the list

#### Scenario: Dashboard
- **GIVEN** any signed-in user on the home page
- **WHEN** the page loads
- **THEN** the top bar shows "Dashboard"

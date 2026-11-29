## ADDED Requirements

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

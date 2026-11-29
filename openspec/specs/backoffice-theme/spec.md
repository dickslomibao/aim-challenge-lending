# backoffice-theme Specification

## Purpose
The colour theme of the backoffice: light, dark or the system setting, how staff choose it, and
how the sidebar and the sign-in page follow it.

## Requirements

### Requirement: Theme choice
The backoffice SHALL offer Light, Dark and System themes. A user who has not chosen SHALL get the
theme of their system setting. A choice SHALL apply at once and SHALL be remembered in that
browser across reloads and sign-ins.

#### Scenario: First visit follows the system
- **GIVEN** a browser with no theme chosen and a light system setting
- **WHEN** the theme menu opens
- **THEN** System is selected and the page shows the light theme

#### Scenario: Choosing dark
- **GIVEN** Rina on any staff page
- **WHEN** she chooses Dark
- **THEN** the page switches to the dark theme and the choice is remembered

#### Scenario: Choosing light again
- **GIVEN** a browser where Dark was chosen
- **WHEN** Light is chosen
- **THEN** the page switches to the light theme and the choice is remembered

### Requirement: Where the switch is
The theme menu SHALL be in the shell's top bar on every staff page and on the sign-in page.

#### Scenario: Top bar
- **GIVEN** a signed-in user on a staff page
- **WHEN** the page loads
- **THEN** the top bar has the theme menu

#### Scenario: Sign-in page
- **GIVEN** a visitor on the sign-in page
- **WHEN** the page loads
- **THEN** the theme menu is shown beside the form

### Requirement: Sidebar and sign-in page follow the theme
The sidebar SHALL be light in the light theme and dark ink in the dark theme. The sign-in page's
brand surface SHALL be pale slate in the light theme and dark ink in the dark theme, with the
WhiteBank mark and name on every screen size.

#### Scenario: Sidebar colours
- **GIVEN** the light theme, then the dark theme
- **WHEN** the shell is shown
- **THEN** the sidebar is white in the light theme and ink in the dark theme

#### Scenario: Sign-in brand surface
- **GIVEN** the light theme, then the dark theme
- **WHEN** the sign-in page is shown
- **THEN** its surface is pale slate in the light theme and ink in the dark theme, with the WhiteBank mark and name

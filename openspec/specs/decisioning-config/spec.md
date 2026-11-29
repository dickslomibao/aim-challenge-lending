# decisioning-config Specification

## Purpose
TBD - created by archiving change add-decisioning-config. Update Purpose after archive.

## Requirements

### Requirement: Decisioning page
The backoffice SHALL provide a read-only Decisioning page under Configuration showing the active
rule set version and three tabs in the order a decision runs: Policy rules (knockout and referral
rules in one table, each with a coloured type), Scoring model (the simple scorecard that stands in
for the AI credit model, the score bands and the risk grades) and Reason codes (staff and
borrower wording).

#### Scenario: Open the page from the sidebar
- **GIVEN** a signed-in staff user with `decisioning.view`
- **WHEN** they choose Configuration › Decisioning
- **THEN** the page shows the title, a short description, the badge "Rule set v1" and the tabs Policy rules, Scoring model and Reason codes, with Policy rules selected

#### Scenario: Policy rules in one table
- **GIVEN** rule set v1
- **WHEN** the Policy rules tab is shown
- **THEN** it lists age, sanctions and AML, and existing default as knockouts (marked red), then debt-to-income above 40%, thin bureau file, amount above the product's auto-approve limit and identity not verified as referral rules (marked amber), each with its pass condition, data source and reason code; it says a failed knockout declines without a score, shows the product's auto-approve limit, and lists bureau, KYC or core unavailable as referrals to manual review

#### Scenario: Scoring model
- **GIVEN** the scorecard in rule set v1
- **WHEN** the user opens the Scoring model tab
- **THEN** it says the simple scorecard stands in for the AI credit model, and shows the base of 560 points, the points for years as a customer, bureau file, debt-to-income, regular salary inflows and recent missed payments, and the score range 450 to 820, with no applicant data

#### Scenario: Bands and grades
- **GIVEN** bands auto-approve from 700, refer from 600 to 699 and decline below 600
- **WHEN** the user opens the Scoring model tab
- **THEN** it shows the three bands and grades A from 740, B 700 to 739, C 600 to 699, D 560 to 599 and E below 560

#### Scenario: Reason codes with borrower wording
- **GIVEN** the reason-code catalogue
- **WHEN** the user opens the Reason codes tab
- **THEN** each code shows its type, staff wording and borrower wording, including a code for a score below 600

#### Scenario: Read-only
- **GIVEN** the Decisioning page is shown
- **WHEN** the user looks for a way to change rules or bands
- **THEN** there is no action to add or change anything, and a note says the configuration is seeded for this release

#### Scenario: No access without decisioning.view
- **GIVEN** a signed-in staff user without `decisioning.view`
- **WHEN** they open Configuration › Decisioning
- **THEN** the page says they do not have access and shows no configuration

### Requirement: Simulated services page
The backoffice SHALL provide a Simulated services page under Configuration that marks the
services as simulations and shows, for each (credit bureau, KYC and AML, core banking customer
profile, core banking product catalogue, e-signature, core banking loan booking), what it returns
for the seeded applicants and a switch between working, outage and timeout.

#### Scenario: Services and their behaviour
- **GIVEN** a user with `simulators.manage`
- **WHEN** the user opens Configuration › Simulated services
- **THEN** the page says the services are simulated, and each card shows its current mode and what it returns for Maria Santos, Joel Reyes and the sanctions case where relevant

#### Scenario: Switch a service to outage
- **GIVEN** the credit bureau is working
- **WHEN** the user switches it to Outage
- **THEN** the card shows Outage as selected and explains that cases needing the bureau will go to manual review

#### Scenario: Switch a service to timeout and back
- **GIVEN** the KYC and AML service is working
- **WHEN** the user switches it to Timeout and then back to Working
- **THEN** the card first shows Timeout with the failure explanation, then Working without it

#### Scenario: After-approval services
- **GIVEN** a user with `simulators.manage`
- **WHEN** the user opens Configuration › Simulated services
- **THEN** there are cards for e-signature and core banking loan booking, and switching either to Outage explains that the case stays retryable without signing or booking twice

#### Scenario: No access without simulators.manage
- **GIVEN** a signed-in staff user without `simulators.manage`
- **WHEN** they open Configuration › Simulated services
- **THEN** the page says they do not have access and shows no switches

### Requirement: Persisted decisioning configuration
The decision configuration SHALL be stored as numbered rule set versions with one published
version per bank. A rule set holds its policy rules (knockout or referral, order, reason code,
wording, data sources, parameters), its scorecard (base, score range, factor points), bands and
grades. Reason codes SHALL be a catalogue with type, staff wording and borrower wording. The
demo seed SHALL add rule set v1, and running it again SHALL change nothing.

#### Scenario: Seeded version
- **GIVEN** a migrated and seeded database
- **WHEN** a user with `decisioning.view` reads the configuration
- **THEN** it is rule set v1 with three knockout rules, four referral rules, base 560, bands at 600 and 700 and grades A to E

#### Scenario: Seed is idempotent
- **GIVEN** a seeded database
- **WHEN** the seed runs again
- **THEN** there is still one published rule set with the same rules, factors and reason codes

### Requirement: Decisioning API
`GET /decisioning/config` SHALL return the published rule set and the reason codes of the
caller's bank and SHALL require `decisioning.view`, answering RFC 9457 problem details: 401
without a valid session, 403 without the permission.

#### Scenario: Allowed reader
- **GIVEN** Leo Santiago (tenant administrator, granted `decisioning.view`)
- **WHEN** he requests `GET /decisioning/config`
- **THEN** the response is 200 with rule set v1

#### Scenario: Refused reader
- **GIVEN** Marco Bautista (loan operations, without `decisioning.view`)
- **WHEN** he requests `GET /decisioning/config`
- **THEN** the response is 403 with code `forbidden`

#### Scenario: No session
- **GIVEN** no session token
- **WHEN** `GET /decisioning/config` is requested
- **THEN** the response is 401 with code `unauthenticated`

### Requirement: Simulated external data
The credit bureau, KYC and AML checks, and the core banking customer profile SHALL each be a
separate simulated service with its own interface, returning synthetic responses for the seeded
applicants, and supporting working, outage and timeout modes. In outage a call fails at once as
unavailable; in timeout it never answers, so the caller's own deadline applies.

#### Scenario: Seeded responses
- **GIVEN** the simulators are working
- **WHEN** they are asked about Maria Santos and Joel Reyes
- **THEN** Maria has a full bureau file with no defaults or missed payments and is a customer since 2020 with regular salary inflows; Joel has a thin file of 7 months and no customer record

#### Scenario: Sanctions hit
- **GIVEN** the KYC and AML simulator is working
- **WHEN** it is asked about Rosa Villanueva
- **THEN** her identity is verified and she has a sanctions hit

#### Scenario: Outage
- **GIVEN** the bureau simulator is in outage mode
- **WHEN** it is asked about any applicant
- **THEN** the call fails as unavailable

#### Scenario: Timeout
- **GIVEN** the KYC and AML simulator is in timeout mode and the caller's deadline is short
- **WHEN** it is asked about any applicant
- **THEN** no answer arrives and the caller treats the service as unavailable once its deadline passes

### Requirement: Simulator modes API
`GET /simulated-services` SHALL list the simulated services with their current mode and seeded
responses, and `PATCH /simulated-services/:key` SHALL set a service's mode to `ok`, `outage` or
`timeout` for the next call, without a restart. Both SHALL require `simulators.manage`. Each
simulator starts in the mode from its environment setting.

#### Scenario: Switch the bureau to outage
- **GIVEN** Leo with `simulators.manage` and the bureau working
- **WHEN** he sets the bureau's mode to `outage`
- **THEN** the response is 200, the list shows the bureau in outage, and the next bureau call fails as unavailable

#### Scenario: Invalid requests
- **GIVEN** Leo with `simulators.manage`
- **WHEN** he sets mode `broken` on the bureau, and mode `outage` on service `xyz`
- **THEN** the first answers 400 `validation` with a field error on `mode` and the second 404 `not_found`

#### Scenario: Refused caller
- **GIVEN** Paolo Tan (loan officer, without `simulators.manage`)
- **WHEN** he requests `PATCH /simulated-services/bureau`
- **THEN** the response is 403 `forbidden` and the mode is unchanged

### Requirement: Translatable text
All fixed text on the two pages SHALL come from the message catalog; rule wording and reason-code
wording are configuration data.

#### Scenario: Labels from messages
- **GIVEN** the English catalog
- **WHEN** the pages render
- **THEN** the titles and section headings match the catalog entries

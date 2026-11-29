## MODIFIED Requirements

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

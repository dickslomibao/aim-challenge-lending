## ADDED Requirements

### Requirement: Daily series
The funnel SHALL include every day of the period (bank's calendar) with the applications submitted
that day and how many of them are booked now, days without applications at zero.

#### Scenario: A week with F1, F2 and Rosa today
- **GIVEN** F1, F2 and Rosa's application submitted today and nothing earlier
- **WHEN** the funnel is read for the last seven days
- **THEN** it lists seven days, the first with 0 submitted and 0 booked, and today with 3 submitted and 1 booked

### Requirement: Outage summary
The funnel SHALL report how the period's applications fared when a service was down: how many were
decided while a decision source (bureau, KYC/AML, core customer) was unavailable, how many of those
were referred to a person and how many declined, how many each source affected, and for core
booking and e-signature the failed attempts, the cases they hit and how many of those cases went
through on retry.

#### Scenario: Bureau outage and a booking retry
- **GIVEN** Maria's application decided while the bureau was down, and another of hers whose booking failed when core was down and then succeeded on retry
- **WHEN** the funnel is read
- **THEN** it shows 1 decided during an outage, 1 referred, 0 declined, 1 for the bureau, and 1 booking failure on 1 case with 1 recovered


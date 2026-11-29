## ADDED Requirements

### Requirement: Approval limit input
The approval limit field on the user form SHALL show the peso sign (₱) before the number and
SHALL accept only digits and one decimal point: other characters SHALL be dropped as they are
typed, thousands separators SHALL be added, at most two decimals SHALL be kept, and the limit
SHALL be sent as a decimal string.

#### Scenario: Letters never reach the approval limit
- **GIVEN** the tenant administrator editing Ben Ocampo
- **WHEN** they clear the approval limit and type "15o,000x"
- **THEN** the field shows ₱ and "15,000", and the saved limit is "15000"

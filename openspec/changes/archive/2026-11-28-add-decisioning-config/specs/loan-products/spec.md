## ADDED Requirements

### Requirement: Auto-approve limit per product
Each product version SHALL carry an auto-approve limit, an exact amount above which an
application that would be auto-approved is referred instead, and the product detail page SHALL
show it. The seeded Personal loan's limit SHALL be ₱300,000.00.

#### Scenario: Personal loan limit
- **GIVEN** the seeded Personal loan
- **WHEN** a user with `products.view` opens its detail page or reads `GET /products/PL`
- **THEN** the auto-approve limit is ₱300,000 on the page and "300000.00" in the response

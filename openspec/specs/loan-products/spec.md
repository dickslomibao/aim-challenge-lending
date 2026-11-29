# loan-products Specification

## Purpose
TBD - created by archiving change add-loan-products. Update Purpose after archive.

## Requirements

### Requirement: Products page
The backoffice SHALL provide a read-only Products page under Configuration that lists the
bank's seeded loan products with name, code, secured or unsecured, the core banking product it
references, amount range, tenor range, channels and status with version, each linking to the
product's detail page. The MVP seeds one product, the unsecured Personal loan. It SHALL say that products are seeded for this release.

#### Scenario: Open the page from the sidebar
- **GIVEN** a signed-in staff user with `products.view`
- **WHEN** they choose Configuration › Products
- **THEN** the page shows the title, a short description, the read-only note, and one product, Personal loan

#### Scenario: Product details in the list
- **GIVEN** Personal loan references CORE-PL-01, is unsecured, ranges ₱20,000 to ₱500,000 over 6 to 36 months, is offered on the mobile app, web and branch, and is published as version 6
- **WHEN** the Products page is shown
- **THEN** its row shows all of those values

#### Scenario: No access without products.view
- **GIVEN** a signed-in staff user without `products.view`
- **WHEN** they open Configuration › Products
- **THEN** the page says they do not have access and shows no products

#### Scenario: No create or edit in this release
- **GIVEN** the Products page is shown
- **WHEN** the user looks for a way to change products
- **THEN** there is no New product or Edit action

### Requirement: Product detail page
Each product SHALL have a read-only detail page showing its terms (core product, secured or
unsecured, amount range, tenor range, channels, version and status) and its monthly add-on
interest rate per risk grade (PRD LND-PC-002, minimal), with a way back to the list. An unknown product code SHALL answer "not found".

#### Scenario: View a product
- **GIVEN** the Products page is shown
- **WHEN** the user clicks anywhere on Personal loan's row, or follows its name link
- **THEN** its detail page opens at /configuration/products/PL with its terms, and the list itself shows no rates

#### Scenario: Interest by risk grade
- **GIVEN** Personal loan's monthly add-on rates are 1.20% for grade A, 1.40% for B, 1.60% for C, 1.80% for D and 2.00% for E
- **WHEN** its detail page is shown
- **THEN** it shows each grade with its rate per month, lowest risk first, and says how interest is worked out

#### Scenario: Unknown product
- **GIVEN** no product has code XX
- **WHEN** the user opens /configuration/products/XX
- **THEN** the page says the product was not found

### Requirement: Persisted products
Products SHALL be stored per bank: a product (code unique per bank, name, core product code),
its versions (amount and tenor ranges with the lowest at most the highest, channels, secured
flag, status, effective date, publisher; at most one published version per product) and a
monthly add-on rate per risk grade for each version. Amounts and rates SHALL be exact decimals,
sent as decimal strings. The demo seed SHALL add the Personal loan and running it again SHALL
change nothing.

#### Scenario: Seeded personal loan
- **GIVEN** a migrated and seeded database
- **WHEN** a user with `products.view` lists products
- **THEN** the response has exactly one product, PL (CORE-PL-01) version 6, published, with "20000.00" and "500000.00" as its amounts, 6 to 36 months, mobile, web and branch, unsecured, and rates "1.20", "1.40", "1.60", "1.80" and "2.00" for grades A to E

#### Scenario: Seed is idempotent
- **GIVEN** a seeded database
- **WHEN** the seed runs again
- **THEN** there is still one product, one published version and five rates

### Requirement: Product read API
`GET /products` SHALL list the published products of the caller's bank with their terms, rates
and core product, and `GET /products/:code` SHALL return one of them. Both SHALL require
`products.view` and answer RFC 9457 problem details: 401 without a valid session, 403 without
the permission, 404 `not_found` for an unknown code.

#### Scenario: Tenant administrator reads products
- **GIVEN** Leo Santiago (tenant administrator, granted `products.view`)
- **WHEN** he requests `GET /products/PL`
- **THEN** the response is 200 with the Personal loan's terms, rates and core product

#### Scenario: Loan officer reads products for an application
- **GIVEN** Paolo Tan (loan officer, granted `products.view` so the New application form can check the product's limits)
- **WHEN** he requests `GET /products/PL`
- **THEN** the response is 200 with the Personal loan's amount and tenor limits

#### Scenario: Refused reader
- **GIVEN** Marco Bautista (loan operations, without `products.view`)
- **WHEN** he requests `GET /products`
- **THEN** the response is 403 with code `forbidden`

#### Scenario: No session
- **GIVEN** no session token
- **WHEN** `GET /products` is requested
- **THEN** the response is 401 with code `unauthenticated`

#### Scenario: Unknown product code
- **GIVEN** Leo Santiago
- **WHEN** he requests `GET /products/XX`
- **THEN** the response is 404 with code `not_found`

### Requirement: Core product from the core banking catalogue
The product's core product name SHALL be read from the core banking product catalogue through
its own interface (a simulated core in this release, PRD principle P2), which can be switched
to an outage or a timeout. A product read SHALL wait for the catalogue only up to a set
deadline. When the catalogue is unavailable, products SHALL still be returned
with the core product code and no name, and the product page SHALL say the core catalogue is
unavailable.

#### Scenario: Core catalogue available
- **GIVEN** the simulated core is working
- **WHEN** Leo requests `GET /products/PL`
- **THEN** the core product is CORE-PL-01 with its catalogue name

#### Scenario: Core does not know the code
- **GIVEN** the simulated core is working but has no product CORE-XX-99
- **WHEN** Leo requests a product that references CORE-XX-99
- **THEN** the response is 200 with no core product name and the catalogue marked available, and the page says the code was not found in the core catalogue rather than that the catalogue is unavailable

#### Scenario: Core catalogue outage
- **GIVEN** the simulated core is switched to an outage
- **WHEN** Leo requests `GET /products/PL`
- **THEN** the response is still 200 with core product CORE-PL-01, no core product name, and a flag saying the core catalogue is unavailable

### Requirement: Product text from the catalog
All fixed text on the Products page SHALL come from the message catalog; product names and
codes are data.

#### Scenario: Labels from messages
- **GIVEN** the English catalog
- **WHEN** the page renders
- **THEN** the title, column names and channel names match the catalog entries

### Requirement: Auto-approve limit per product
Each product version SHALL carry an auto-approve limit, an exact amount above which an
application that would be auto-approved is referred instead, and the product detail page SHALL
show it. The seeded Personal loan's limit SHALL be ₱300,000.00.

#### Scenario: Personal loan limit
- **GIVEN** the seeded Personal loan
- **WHEN** a user with `products.view` opens its detail page or reads `GET /products/PL`
- **THEN** the auto-approve limit is ₱300,000 on the page and "300000.00" in the response

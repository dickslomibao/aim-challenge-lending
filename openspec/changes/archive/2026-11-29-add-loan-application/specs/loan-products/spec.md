## REMOVED Requirements

### Requirement: Products API
**Reason**: The loan officer now holds `products.view`, so the scenario that refused the loan
officer no longer holds.
**Migration**: Replaced by "Product read API" below, with the same rules and loan operations as
the refused reader.

## ADDED Requirements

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

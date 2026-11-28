## Why
The MVP takes a personal loan from application to booking, and the challenge mechanics (2a, 2b)
need "a seeded personal loan product with amount and tenor limits" that the backend enforces.
Booking needs an interest rate for the repayment schedule (mechanics 5a, 5b; PRD LND-PC-002),
and the product must reference a core banking product, since core owns servicing (PRD
principle P2, LND-PC-001). Staff need to see the product they lend against.

## What Changes
- **Data**: tables `products`, `product_versions` and `product_rates` with a migration, and an
  idempotent seed of the one MVP product, the unsecured Personal loan (PL, CORE-PL-01, version 6:
  ₱20,000–₱500,000, 6–36 months, mobile, web, branch; monthly add-on rates A 1.20 to E 2.00).
- **Permission**: `products.view`, granted to the tenant administrator.
- **API**: `GET /products` and `GET /products/:code`, read-only, tenant-scoped, problem
  details (401, 403, 404).
- **Core catalogue port**: `CoreProductCatalog` in `packages/contracts`; a simulated core in
  `apps/api` (switchable to outage or timeout) supplies the core product name; a core failure
  never fails the product read.
- **Backoffice**: Configuration › Products, read-only: a table of products (whole row opens the
  product) and a detail page per product with its terms and interest by risk grade; no-access,
  load-error, core-unavailable and not-found states. `products` added to the `/api` proxy.

Modules: `packages/contracts` (port), `packages/base` (products module, migration, seed,
permission), `apps/api` (simulated core, wiring, e2e tests), `apps/backoffice` (routes,
`features/products`, messages, Users and roles permission list).

## Capabilities
### New Capabilities
- `loan-products`: viewing the bank's seeded loan products built on core products.

### Modified Capabilities
None. (`products.view` joins the permission catalog shown on Users and roles.)

## Out of scope
- Products other than the Personal loan; creating and editing products (LND-PC-001); product
  versioning with maker-checker (PC-005); pricing grids by segment and channel, fees; document
  checklists, form fields, export and import, eligibility pre-check (PC-003, 004, 007, 008).
- Secured lending and collateral rules (LND-PC-009, LND-COL-*, F5). Assumption: F1 and F2 use
  the unsecured Personal loan (F1 is titled a personal loan; F2 names no product but fits its
  limits; the prototype marks it `secured: false`; neither flow has a collateral step).
- Checking product ranges against the core product's limits (the simulated core does not model
  limits yet).
- Hiding the Products item in the sidebar by permission (the page and API check it).

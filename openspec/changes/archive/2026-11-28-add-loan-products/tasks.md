## 1. Contracts and data
- [x] 1.1 `CoreProductCatalog` port, token and `CoreUnavailableError` in packages/contracts
- [x] 1.2 Products entities and migration (tables, checks, one-published index)
- [x] 1.3 `products.view` in the permission catalog, granted to the tenant administrator; area order includes products
- [x] 1.4 Idempotent `seedProducts()` (PL v6 and its rates), run by `db:seed` after the access seed

## 2. API
- [x] 2.1 `SimulatedCoreCatalog` with ok, outage and timeout modes; `SimulatedServicesModule` binds the port
- [x] 2.2 `ProductsModule`: `GET /products` and `GET /products/:code` with `products.view`, tenant scope, 404 problem details (a code outside the stored pattern answers 404 without querying), core name with a service deadline (`CORE_TIMEOUT_MS`) and outage fallback
- [x] 2.3 Wiring in apps/api (module, entities, seed, `.env.example`)

## 3. Backoffice
- [x] 3.1 Types, DTO mapping, query keys, server loaders and proxy queries; `products` in `PROXIED`
- [x] 3.2 Products list (read-only note, table, whole row opens the product)
- [x] 3.3 Product detail page with terms and interest by risk grade; translated not-found page for unknown codes
- [x] 3.4 No-access, load-error and core-unavailable states
- [x] 3.5 `products.view` in the Users and roles permission list and messages
- [x] 3.6 All fixed text in messages/en.json

## 4. Tests
- [x] 4.1 Unit: simulated core modes and env parsing; service deadline and timeout setting
- [x] 4.2 e2e: seeded PL values, idempotent seed, Leo 200, Paolo 403, no token 401, unknown 404 with a generic detail, core does not know the code (available, no name), core outage and timeout still 200 with no name, database rules, tenant scope; permission catalog length and area order
- [x] 4.3 Component: list (seeded row, values, column names from messages, load error with retry, no create or edit, core unavailable, row click, no access); detail (terms, rates in order with the full explanation, missing rate placeholder, core outage note, core-unknown label, 404, no access); server page calls not-found only on an API 404; translated not-found page; proxy forwards products

## 5. Shared changes
- [x] 5.1 Move peso helpers to `apps/backoffice/src/lib/money/` (users-roles and products import them)
- [x] 5.2 Shared query client: no retries on the server; browser retries 5xx and network errors up to twice; tests for both
- [x] 5.3 ESLint and Prettier for packages/contracts

## 6. Docs
- [x] 6.1 docs/ERD.md products section and permission row; AGENTS.md proxy areas and adapters

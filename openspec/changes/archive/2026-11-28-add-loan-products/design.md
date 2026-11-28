## Context
The challenge needs one seeded product with limits the backend enforces and a rate for the
schedule. The PRD's full configurator (LND-PC-001 to 009) is deferred.

## Decisions
- **Versions, even for one product.** `products` holds the identity (code unique per tenant,
  name, core product code); `product_versions` holds the terms (`CHECK` min ≤ max for amount and
  tenor, at least one channel, partial unique index `product_versions_one_published`);
  `product_rates` holds one `numeric(5,2)` percent per version and grade. A later application
  points at the version it was checked against, so decisions stay reproducible if terms change
  (mechanics 3d). Single-table alternative: quicker, but loses that.
- **Exact money.** Amounts `numeric(15,2)` and rates `numeric(5,2)`, sent as decimal strings
  (ADR-003 R5); the UI formats strings and never parses floats.
- **Add-on rate per risk grade.** The prototype's monthly add-on rates (A 1.20 to E 2.00).
  Interest = principal × rate × months; lending owns the rate, the core owns the maths (P2).
  Diminishing-balance amortisation was the alternative; the choice is recorded in the design
  notes when booking is built.
- **Core catalogue behind a port.** `CoreProductCatalog.getProduct(code)` with token
  `CORE_PRODUCT_CATALOG`; `SimulatedCoreCatalog` (apps/api/src/adapters) has modes `ok`,
  `outage`, `timeout` (env `SIMULATED_CORE_MODE`, switchable in tests), bound in
  `SimulatedServicesModule`. `timeout` never answers, like a hung core; the products service
  owns the deadline (`CORE_TIMEOUT_MS`, default 3000) so a real core that hangs cannot hang a
  product read. On failure the API returns the core code with `name: null` and
  `coreAvailable: false`, logs a warning, and the page says so. This sets the pattern for the
  bureau, KYC and booking simulators.
- **Permission `products.view`** (area products, level view), granted to the tenant
  administrator, matching the prototype (Products is configuration for risk, admin and
  compliance; only the admin is seeded). Loan officers will see product limits through the
  application flow, not this page.
- **Read-only screens.** The list is a table whose whole row opens the product (the name stays a
  real link for keyboards); rates are on the detail page only. Server pages prefetch with the
  caller's token; an API 404 renders the route's translated not-found page (HTTP 200 because
  the shell streams first, a known Next.js behaviour).
- **Shared backoffice changes.** Peso formatting (`money.ts`, `usePeso`) moves from the
  users-roles feature to `src/lib/money/`, since products formats pesos too. The shared query
  client stops retrying on the server (a failing API call renders the page at once and the
  browser query retries 5xx and network errors up to twice, never 4xx); this also applies to
  Users and roles. `packages/contracts` gets the same ESLint and Prettier setup as the other
  packages, now that it holds code.
- **Any core failure is contained.** The service turns any error from the core port (outage,
  timeout, or an adapter error it did not translate) into `coreAvailable: false`.
- **Seed** runs after the access seed with fixed IDs and `ON CONFLICT DO NOTHING`, so it is
  idempotent and keeps app changes.

## Risks
- The simulated core holds only CORE-PL-01 and no limits; ranges are not yet checked against
  the core product.
